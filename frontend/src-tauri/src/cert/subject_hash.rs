//! OpenSSL pre-1.0.0 X.501 Name hash (`-subject_hash_old`), used by Android's
//! system CA store for `<hash>.0` file names.
//!
//! Despite the "old" name the value/tag canonicalization
//! (`asn1_string_canon`: lowercase, whitespace folding) is NOT applied here —
//! OpenSSL's `X509_NAME_hash_old` digests `x->bytes`, the plain re-encoded
//! Name DER. Attribute values keep their original tag, content and order —
//! no canonicalization and no SET member sorting are applied. Hash =
//! MD5(Name DER), first 4 bytes as little-endian hex. Verified byte-for-byte
//! against `openssl x509 -noout -subject_hash_old` in `tests`.

use md5::{Digest, Md5};
use x509_parser::asn1_rs::Tag;
use x509_parser::prelude::*;

pub fn subject_hash_old_pem(pem: &str) -> Result<String, String> {
    let (_, parsed) = x509_parser::pem::parse_x509_pem(pem.as_bytes())
        .map_err(|error| format!("failed to parse CA PEM: {error}"))?;
    subject_hash_old_der(&parsed.contents)
}

pub fn subject_hash_old_der(der: &[u8]) -> Result<String, String> {
    let (_, certificate) =
        x509_parser::parse_x509_certificate(der).map_err(|error| format!("bad CA DER: {error}"))?;
    let name_der = canonical_name(certificate.subject())?;
    let digest = Md5::digest(&name_der);
    Ok(format!(
        "{:08x}",
        u32::from_le_bytes([digest[0], digest[1], digest[2], digest[3]])
    ))
}

fn canonical_name(name: &X509Name<'_>) -> Result<Vec<u8>, String> {
    let mut body = Vec::new();
    for rdn in name.iter_rdn() {
        let mut set_content = Vec::new();
        for atv in rdn.iter() {
            set_content.extend_from_slice(&encode_atv(atv));
        }
        write_tlv(&mut body, 0x31, &set_content);
    }
    let mut name_der = Vec::new();
    write_tlv(&mut name_der, 0x30, &body);
    Ok(name_der)
}

fn encode_atv(atv: &AttributeTypeAndValue<'_>) -> Vec<u8> {
    let value = atv.attr_value();
    let mut content = Vec::new();
    write_tlv(&mut content, Tag::Oid.0 as u8, atv.attr_type().as_bytes());
    write_tlv(&mut content, value.tag().0 as u8, value.as_bytes());
    let mut tlv = Vec::new();
    write_tlv(&mut tlv, 0x30, &content);
    tlv
}

fn write_tlv(out: &mut Vec<u8>, tag: u8, content: &[u8]) {
    out.push(tag);
    let len = content.len();
    if len < 0x80 {
        out.push(len as u8);
    } else {
        let bytes = len.to_be_bytes();
        let first = bytes.iter().position(|&byte| byte != 0).unwrap_or(7);
        out.push(0x80 | (8 - first) as u8);
        out.extend_from_slice(&bytes[first..]);
    }
    out.extend_from_slice(content);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hash_of(subject: &[(&str, &str)]) -> String {
        let mut name = rcgen::DistinguishedName::new();
        for (oid, value) in subject {
            let dn_type = match *oid {
                "CN" => rcgen::DnType::CommonName,
                "O" => rcgen::DnType::OrganizationName,
                "C" => rcgen::DnType::CountryName,
                other => panic!("unsupported dn type {other}"),
            };
            name.push(dn_type, *value);
        }
        let mut params = rcgen::CertificateParams::default();
        params.distinguished_name = name;
        let key = rcgen::KeyPair::generate().unwrap();
        let cert = params.self_signed(&key).unwrap();
        subject_hash_old_pem(&cert.pem()).unwrap()
    }

    // Expected values were produced by piping the very same rcgen certificates
    // through `openssl x509 -noout -subject_hash_old`; do not "fix" them by
    // copying values out of this crate.

    #[test]
    fn matches_openssl_baseline_layout() {
        assert_eq!(
            hash_of(&[
                ("C", "US"),
                ("O", "Dingdong Proxy"),
                ("CN", "Dingdong Proxy Root CA"),
            ]),
            "875b1b8f"
        );
    }

    #[test]
    fn preserves_case_and_interior_spaces() {
        assert_eq!(hash_of(&[("CN", "MiXeD CaSe NAME")]), "f0598922");
        assert_eq!(hash_of(&[("CN", "Double  Space")]), "93268461");
    }

    #[test]
    fn preserves_padding_whitespace_and_non_ascii() {
        // subject_hash_old does NOT canonicalize: padding, tab and case all
        // feed the hash unchanged.
        assert_eq!(hash_of(&[("CN", "  Padded\tCN  ")]), "8cff1b2c");
        assert_ne!(
            hash_of(&[("CN", "  Padded\tCN  ")]),
            hash_of(&[("CN", "Padded CN")])
        );
        assert_eq!(hash_of(&[("CN", "Dingdong 铃铛")]), "6e4cb708");
    }

    #[test]
    fn keeps_multi_valued_rdn_member_order() {
        // Self-signed certificate whose subject stores an unsorted multi-valued
        // RDN (zzz before aaa); subject_hash_old preserves the stored member
        // order, so the hash covers zzz-before-aaa.
        let hex = "3082018a3082012fa00302010202146bf0afa247dbfe7ed9740fd0bb64e1f71fa8a7a9300a06082a8648ce3d040302301a3118301606035504030c0f4d695865442043615365204e414d45301e170d3236313130363135343332345a170d3236313130373135343332345a301a3118300a06035504030c037a7a7a300a06035504030c036161613059301306072a8648ce3d020106082a8648ce3d03010703420004c00b5ae7cbbc4d73d8bfed8ba8012282f052b880e9b4aed4b45932fe8ed661698d07499994b18cb886fac6b114ff362ca3565d6d64f12cba98d7e459be7192f0a3533051301d0603551d0e04160414321eb96ab94509fd4a7561a9a2f41f6352c95d0a301f0603551d23041830168014321eb96ab94509fd4a7561a9a2f41f6352c95d0a300f0603551d130101ff040530030101ff300a06082a8648ce3d0403020349003046022100c90f1a6b450d6b6838cfbcc903f299588e75c26b568ca10bc7804f76e1cff003022100cd9738b5f50080331895039f1b3cec4af1461975e28c2ffa6e569f4b7b892f3a";
        let mut der = Vec::with_capacity(hex.len() / 2);
        let mut idx = 0;
        while idx < hex.len() {
            der.push(u8::from_str_radix(&hex[idx..idx + 2], 16).unwrap());
            idx += 2;
        }
        assert_eq!(subject_hash_old_der(&der).unwrap(), "6f6f4b97");
    }

    #[test]
    fn rejects_garbage() {
        assert!(subject_hash_old_der(b"not a cert").is_err());
        let bad_pem = "-----BEGIN CERTIFICATE-----\nAAA\n-----END CERTIFICATE-----";
        assert!(subject_hash_old_pem(bad_pem).is_err());
    }
}

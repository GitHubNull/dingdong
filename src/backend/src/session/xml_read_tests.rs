use super::get_value;

#[test]
fn reads_leaf_text_by_absolute_path() {
    let xml = "<root><item>value</item></root>";
    assert_eq!(get_value(xml, "/root/item"), Some("value".to_string()));
}

#[test]
fn reads_first_match_by_descendant_path() {
    let xml = "<root><x><token>a</token></x><y><token>b</token></y></root>";
    assert_eq!(get_value(xml, "//token"), Some("a".to_string()));
}

#[test]
fn reads_attribute_value() {
    let xml = "<root><item id=\"42\">text</item></root>";
    assert_eq!(get_value(xml, "/root/item/@id"), Some("42".to_string()));
}

#[test]
fn reads_attribute_from_self_closing_tag() {
    let xml = "<root><item id='7'/></root>";
    assert_eq!(get_value(xml, "/root/item/@id"), Some("7".to_string()));
}

#[test]
fn honors_predicate_index() {
    let xml = "<root><i>1</i><i>2</i><i>3</i></root>";
    assert_eq!(get_value(xml, "/root/i[2]"), Some("2".to_string()));
    assert_eq!(get_value(xml, "/root/i[9]"), None);
}

#[test]
fn concatenates_descendant_text() {
    let xml = "<root><a>pre<b>x</b>post</a></root>";
    assert_eq!(get_value(xml, "/root/a"), Some("prexpost".to_string()));
}

#[test]
fn empty_element_returns_empty_string() {
    let xml = "<root><a/></root>";
    assert_eq!(get_value(xml, "/root/a"), Some(String::new()));
}

#[test]
fn decodes_entities_in_text_and_cdata_is_raw() {
    let xml = "<root><a>a&amp;b</a><b><![CDATA[x<y]]></b></root>";
    assert_eq!(get_value(xml, "/root/a"), Some("a&b".to_string()));
    assert_eq!(get_value(xml, "/root/b"), Some("x<y".to_string()));
}

#[test]
fn missing_path_and_invalid_xml_return_none() {
    assert_eq!(get_value("<root><a>1</a></root>", "/root/b"), None);
    assert_eq!(get_value("<root><a>1</root>", "/root/a"), None);
    assert_eq!(get_value("   ", "/root/a"), None);
}

#[test]
fn attr_missing_on_first_match_falls_through() {
    let xml = "<root><item>no</item><item id=\"9\">yes</item></root>";
    assert_eq!(get_value(xml, "/root/item/@id"), Some("9".to_string()));
}

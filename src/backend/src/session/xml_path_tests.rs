use super::set_value;

fn replace(xml: &str, expr: &str, value: &str) -> String {
    set_value(xml, expr, value).expect("xml should parse")
}

#[test]
fn replaces_text_by_absolute_path() {
    let xml = "<root><token>old</token><other>x</other></root>";
    assert_eq!(
        replace(xml, "/root/token", "NEW"),
        "<root><token>NEW</token><other>x</other></root>"
    );
}

#[test]
fn replaces_text_by_descendant_path() {
    let xml = "<s:Envelope><s:Body><token>old</token></s:Body></s:Envelope>";
    assert_eq!(
        replace(xml, "//s:Body/token", "NEW"),
        "<s:Envelope><s:Body><token>NEW</token></s:Body></s:Envelope>"
    );
    assert_eq!(
        replace(xml, "//token", "NEW"),
        "<s:Envelope><s:Body><token>NEW</token></s:Body></s:Envelope>"
    );
}

#[test]
fn replaces_indexed_attribute() {
    let xml = r#"<root><item id="a"/><item id="b"/></root>"#;
    assert_eq!(
        replace(xml, "/root/item[2]/@id", "NEW"),
        r#"<root><item id="a"/><item id="NEW"/></root>"#
    );
}

#[test]
fn replaces_single_quoted_attribute() {
    let xml = "<root><item id='a'/></root>";
    assert_eq!(
        replace(xml, "/root/item/@id", "N"),
        "<root><item id='N'/></root>"
    );
}

#[test]
fn expands_empty_element() {
    assert_eq!(
        replace("<root><token/></root>", "/root/token", "v"),
        "<root><token>v</token></root>"
    );
    assert_eq!(
        replace(r#"<root><token cnt="1" /></root>"#, "//token", "v"),
        r#"<root><token cnt="1" >v</token></root>"#
    );
}

#[test]
fn keeps_document_untouched_when_no_match() {
    let xml = "<?xml version=\"1.0\"?><root><a>x</a></root>";
    assert_eq!(replace(xml, "/root/missing", "v"), xml);
}

#[test]
fn escapes_special_characters_in_text() {
    assert_eq!(
        replace("<root><a>old</a></root>", "/root/a", "a&<b"),
        "<root><a>a&amp;&lt;b</a></root>"
    );
}

#[test]
fn escapes_quotes_in_attribute() {
    assert_eq!(
        replace(r#"<root><a id="x"/></root>"#, "/root/a/@id", r#"q"w"#),
        r#"<root><a id="q&quot;w"/></root>"#
    );
}

#[test]
fn outer_match_wins_over_nested() {
    assert_eq!(
        replace("<root><a><a>x</a></a></root>", "//a", "v"),
        "<root><a>v</a></root>"
    );
}

#[test]
fn indexed_segment_counts_siblings() {
    let xml = "<root><g><item>1</item><item>2</item></g><g><item>3</item></g></root>";
    assert_eq!(
        replace(xml, "//g/item[1]", "v"),
        "<root><g><item>v</item><item>2</item></g><g><item>v</item></g></root>"
    );
}

#[test]
fn invalid_xml_returns_none() {
    assert!(set_value("<root><a></root>", "/root/a", "v").is_none());
}

#[test]
fn invalid_expression_returns_none() {
    assert!(set_value("<root><a>x</a></root>", "", "v").is_none());
    assert!(set_value("<root><a>x</a></root>", "//", "v").is_none());
    assert!(set_value("<root><a>x</a></root>", "//a[0]", "v").is_none());
    assert!(set_value("<root><a>x</a></root>", "//@id", "v").is_none());
}

#[test]
fn replaces_text_by_bare_dotted_path() {
    let xml = "<user><id>1</id><token>old</token></user>";
    assert_eq!(
        replace(xml, "user.token", "NEW"),
        "<user><id>1</id><token>NEW</token></user>"
    );
}

#[test]
fn replaces_attribute_by_bare_dotted_path() {
    let xml = r#"<root><item id="a"/><item id="b"/></root>"#;
    assert_eq!(
        replace(xml, "root.item[2].@id", "N"),
        r#"<root><item id="a"/><item id="N"/></root>"#
    );
}

#[test]
fn leading_slash_keeps_dot_in_element_name() {
    let xml = "<a.b><c>old</c></a.b>";
    assert_eq!(replace(xml, "/a.b/c", "NEW"), "<a.b><c>NEW</c></a.b>");
    assert_eq!(replace(xml, "a.b.c", "NEW"), "<a.b><c>old</c></a.b>");
}

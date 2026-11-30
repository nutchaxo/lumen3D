"""The root .htaccess must send every HTML-like document, in any letter case, to _serve.php."""
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class HtaccessHtmlRule(unittest.TestCase):
    def test_rule_is_case_insensitive_and_covers_html_like_extensions(self):
        text = (ROOT / ".htaccess").read_text(encoding="utf-8")
        rules = [l.strip() for l in text.splitlines()
                 if l.strip().startswith("RewriteRule") and "_serve.php" in l and "html" in l
                 and "favicon" not in l]
        self.assertEqual(len(rules), 1, rules)
        rule = rules[0]
        flags = re.search(r"\[([^\]]*)\]\s*$", rule).group(1).split(",")
        self.assertIn("NC", flags)
        for ext in ("html", "htm", "xhtml", "shtml"):
            self.assertIn(ext, rule)


if __name__ == "__main__":
    unittest.main()

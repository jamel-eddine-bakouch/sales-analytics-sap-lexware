"""The author credit is required by the LICENSE; these checks fail if it is removed or changed."""
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
NAME = "Jamel Eddine Bakouch"
LINK = "https://www.linkedin.com/in/jamell-eddine-bakouch/"


def test_licence_keeps_attribution_clause():
    text = (ROOT / "LICENSE").read_text()
    assert NAME in text and LINK in text and "Designed & built by" in text


def test_credit_module_has_name_and_link():
    src = (ROOT / "dashboard/src/credit.tsx").read_text()
    assert f'name: "{NAME}"' in src and f'linkedin: "{LINK}"' in src


def test_app_shows_credit_in_all_three_places():
    app = (ROOT / "dashboard/src/App.tsx").read_text()
    for part in ("<BootCredit />", "<RailSignature />", "<ProfileCard"):
        assert part in app, f"{part} was removed from App.tsx"

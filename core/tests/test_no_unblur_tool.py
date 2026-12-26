"""No script here may open a picture file. Every picture is drawn from a made-up secret."""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent

def test_nothing_opens_a_picture():
    for f in [*ROOT.glob("blurcore/*.py"), *ROOT.glob("tools/*.py")]:
        s = f.read_text()
        for bad in ("cv2.imread", "Image.open", "cv2.VideoCapture", "--image", "--picture"): assert bad not in s, (f.name, bad)

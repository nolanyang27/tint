"""Made-up secrets. Nothing here comes from a real person, and nothing is saved.

Names combine first and last names at random from the 1990 US Census frequency
lists. Each list is cut by hash, so dev and test names never appear in training.
Card numbers always fail the Luhn check, so none can be a real card.
"""
import hashlib, pathlib, random, string

HERE = pathlib.Path(__file__).parent / "lists"
CHARSET = " " + string.digits + string.ascii_uppercase + string.ascii_lowercase + ".,-_@()+/#:&'!?$%*="
KINDS = ["phone", "card", "code", "name", "email", "address", "random", "phrase"]
CLEAR = "".join(c for c in string.ascii_letters + string.digits if c not in "0Oo1lI")  # no look-alikes
STREETS = ["Street", "Avenue", "Road", "Lane", "Drive", "Court", "Way", "St", "Ave", "Rd", "Ln", "Dr", "Blvd"]
STATES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split()

def split_of(word):
    h = int(hashlib.sha256(word.lower().encode()).hexdigest(), 16) % 10
    return "test" if h == 0 else "dev" if h == 1 else "train"

def load(name, split):
    return [w for w in (HERE / name).read_text().split() if split_of(w) == split]

def luhn_ok(digits):
    s = 0
    for i, d in enumerate(reversed(digits)):
        d = int(d) * (1 + i % 2); s += d - 9 if d > 9 else d
    return s % 10 == 0

class MadeUp:
    def __init__(self, split, seed):
        self.r = random.Random(f"{split}-{seed}")
        self.train = split == "train"
        self.first, self.last, self.words = (load(f + ".txt", split) for f in ("first", "last", "words"))

    def fill(self, tpl):
        r = self.r
        return "".join(r.choice(string.digits) if c == "d" else r.choice(self.upper) if c == "X" else c for c in tpl)
    upper = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

    def phone(self):
        return self.fill(self.r.choice(["(ddd) ddd-dddd", "ddd-ddd-dddd", "+1 ddd ddd dddd", "ddd.ddd.dddd", "ddd ddd dddd"]))
    def card(self):
        while True:
            s = self.fill(self.r.choice(["dddd dddd dddd dddd", "dddd-dddd-dddd-dddd"]))
            if not luhn_ok([c for c in s if c.isdigit()]): return s
    def code(self):
        return self.fill(self.r.choice(["dddddd", "ddd ddd", "XXXX-XXXX", "XXXXXXXX", "XXXX-XXXX-XXXX"]))
    def name(self):
        r = self.r; mid = f" {r.choice(string.ascii_uppercase)}." if r.random() < .12 else ""
        return f"{r.choice(self.first)}{mid} {r.choice(self.last)}"
    def email(self):
        r = self.r; a = r.choice(self.first).lower(); b = r.choice(self.last).lower(); w = r.choice(self.words)
        local = r.choice([a + "." + b, a[0] + b, a + b, a + str(r.randrange(100)), w + "_" + b, b + str(r.randrange(1000)), w + a])
        dom = r.choice(self.words) + r.choice(["", "", "mail", "post", r.choice(self.words)])
        return f"{local}@{dom}.{r.choice(['com', 'com', 'org', 'net', 'edu', 'io', 'co'])}"
    def address(self):
        r = self.r; w = r.choice(self.last if r.random() < .5 else self.words).capitalize()
        s = f"{r.randrange(1, 9999)} {w} {r.choice(STREETS)}"
        if r.random() < .25: s += f", Apt {r.randrange(1, 60)}{r.choice(['', '', 'A', 'B', 'C'])}"
        elif r.random() < .25: s += f", {r.choice(self.words).capitalize()}, {r.choice(STATES)}"
        return s
    def random(self):
        r = self.r; al = CLEAR
        if self.train: al = r.choice([CLEAR, string.ascii_letters + string.digits, CHARSET[1:], string.ascii_lowercase, string.ascii_lowercase + string.digits, string.ascii_uppercase + string.digits])
        return "".join(r.choice(al) for _ in range(r.randint(6, 14) if self.train else 10))
    def phrase(self):
        r = self.r; ws = [r.choice(self.words if r.random() < .5 else self.last).lower() for _ in range(r.randint(1, 4))]
        s = r.choice([" ", " ", "-", ""]).join(ws)
        s = r.choice([s, s, s.capitalize(), s.title(), s.upper()])
        return s + r.choice(["", "", "!", str(r.randrange(100)), "?", f": {r.randrange(10000)}", f" ${r.randrange(1000)}"])
    def password(self):
        """Made-up short passwords, matched in length and character mix to the list Garske and Noack used
        (mean 6.7 characters, range 3-16, 72% letters only, 20% digits only). Never the list itself."""
        r = self.r; u = r.random(); short = [w.lower() for w in self.words + self.first + self.last if 4 <= len(w) <= 9]
        if u < .72: return r.choice(short)
        if u < .92: return "".join(r.choice(string.digits) for _ in range(r.choice([4, 6, 6, 6, 7, 8, 8])))
        return r.choice([w for w in short if len(w) <= 6]) + str(r.randrange(1, 100))
    def draw(self, kind=None):
        kind = kind or self.r.choices(KINDS, [12, 10, 12, 18, 14, 12, 14, 8])[0]
        while True:
            s = getattr(self, kind)()
            if len(s) <= 34: return kind, s

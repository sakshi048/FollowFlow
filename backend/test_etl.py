import unittest

from etl import normalize


class DeadlineTests(unittest.TestCase):
    def test_mixed_deadlines_in_ist(self):
        dates = ["2026-12-21 10:00", "21-12-2026 10:30", "04-05-2027 00:15",
                 "31-02-2027 11:00", "12/21/2026 10:30", ""]
        csv = "company,name,email,value,action,due\n" + "\n".join(
            f"Example,Alex,alex@example.com,200,Call,{date}" for date in dates
        )
        self.assertEqual([row["due"] for row in normalize(csv)], [
            "2026-12-21T04:30:00Z", "2026-12-21T05:00:00Z",
            "2027-05-03T18:45:00Z", "", "", ""
        ])


if __name__ == "__main__":
    unittest.main()

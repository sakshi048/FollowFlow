import unittest
from insights import analyze
from etl import normalize

class Analytics(unittest.TestCase):
    def setUp(self):
        self.data=dict(now='2026-07-10T00:00:00Z',staff=[dict(name='Owner',id='A')],leads=[],tasks=[],tickets=[],customers=[])

    def test_forecast_minimum_and_month_boundary(self):
        for m in range(1,7):
            self.data['leads'].append(dict(ownerId='A',value=m,stage='Won',booked=m,wonAt=f'2026-0{m}-01T00:00:00Z'))
        self.assertEqual(analyze(self.data)['forecast'],5)
        self.data['leads'][0]['wonAt']='2025-12-31T18:29:00Z'
        self.assertIsNone(analyze(self.data)['forecast'])
        self.data['leads'][0]['wonAt']='2025-12-31T18:30:00Z'
        self.assertEqual(analyze(self.data)['forecast'],5)

    def test_duplicates_and_overdue(self):
        self.data['customers']=[dict(id=str(i),company='Sample',email=email,phone=phone)
         for i,(email,phone) in enumerate([(' A@test.invalid ','+91 98765 43210'),('a@test.invalid','9876543210')])]
        action=dict(completed=None,cancelled=False,due='2026-06-20T00:00:00Z')
        self.data['leads']=[dict(stage='New',ownerId='A',email='lead@test.invalid',value='100000.25',company='Test',actions=[action,action])]
        result=analyze(self.data)
        self.assertEqual(result['overdue'],100000.25)
        self.assertEqual(result['scores'][0]['score'],30)
        self.assertEqual(len(result['matches']),2)
        self.assertEqual(result['performance'][0]['overdue'],1)

    def test_csv(self):
        raw='company,name,email,value,action,due\n A , Sam , TEST@foo.com ,10, Call ,2030-01-01 00:00'
        row=normalize(raw)[0]
        self.assertEqual(row['email'],'test@foo.com')
        self.assertEqual(row['due'],'2029-12-31T18:30:00Z')
        with self.assertRaises(ValueError):
            normalize(raw+',extra')

if __name__=='__main__':
    unittest.main()

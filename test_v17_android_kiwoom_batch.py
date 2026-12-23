import unittest
import v17_android_kiwoom_batch as m

class BatchTest(unittest.TestCase):
    def run_batch(self, error=None, day=m.REFERENCE_DAY):
        calls, pauses = [], []
        def request(url, body, headers=None):
            calls.append(url)
            if url == m.TOKEN_URL:
                return {'return_code':3,'return_msg':'8050'} if error=='ip' else {'return_code':0,'token':'synthetic'}
            self.assertEqual(url,m.CHART_URL)
            self.assertEqual(headers,{'Authorization':'Bearer synthetic','api-id':'ka11081'})
            self.assertEqual(body['upd_stkpc_tp'],'0')
            self.assertEqual(body['base_dt'],day)
            symbol=body['stk_cd']
            n=m.REFERENCE_CLOSES[symbol]
            row=dict(dt=day,open_pric=str(n),high_pric=str(n+2),low_pric=str(n-2),cur_prc=str(n),trde_qty='50')
            if symbol==m.SYMBOLS[-1]:
                if error=='mismatch': row['cur_prc']=str(n+1)
                if error=='invalid': row['high_pric']='1'
                if error=='api': return {'return_code':3,'return_msg':'synthetic'}
            return {'return_code':0,'stk_cd':symbol,'result_list':[] if error=='missing' else [row,row] if error=='duplicate' else [row]}
        return m.collect('synthetic','synthetic',day,request,pauses.append),calls,pauses
    def test_success(self):
        r,c,p=self.run_batch()
        self.assertTrue(r['ok'])
        self.assertEqual(r['referenceMatches'],6)
        self.assertEqual([b['symbol'] for b in r['bars']],list(m.SYMBOLS))
        self.assertEqual(c,[m.TOKEN_URL]+[m.CHART_URL]*6)
        self.assertEqual(p,[1]*5)
        self.assertFalse(r['signalEligible'])
    def test_ip(self):
        r,c,_=self.run_batch('ip')
        self.assertFalse(r['ok']); self.assertEqual(r['detail'],'8050'); self.assertEqual(c,[m.TOKEN_URL])
    def test_mismatch(self):
        r,_,_=self.run_batch('mismatch'); self.assertEqual(r['referenceMatches'],5); self.assertFalse(r['signalEligible'])
    def test_partial(self):
        r,_,_=self.run_batch('api'); self.assertFalse(r['ok']); self.assertEqual(r['collected'],5)
    def test_missing(self):
        with self.assertRaises(ValueError): self.run_batch('missing')
    def test_duplicate(self):
        with self.assertRaises(ValueError): self.run_batch('duplicate')
    def test_bad_ohlc(self):
        with self.assertRaises(ValueError): self.run_batch('invalid')
    def test_no_reference(self):
        r,_,_=self.run_batch(day='20261221'); self.assertIsNone(r['referenceMatches'])

if __name__=='__main__': unittest.main()

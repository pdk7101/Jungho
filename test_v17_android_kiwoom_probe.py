import unittest
from v17_android_kiwoom_probe import probe, SYMBOL, TOKEN_URL, CHART_URL
DAY='20261222'
ROW=dict(dt=DAY,open_pric='3680',high_pric='3690',low_pric='3670',cur_prc='3680',trde_qty='1447177')
def answer(rows=None):
 return {'return_code':0,'stk_cd':SYMBOL,'result_list':[ROW] if rows is None else rows}
class TestProbe(unittest.TestCase):
 def call(self, chart=None, token=None):
  seen=[]
  def request(url,body,headers=None):
   seen.append(url)
   if url==TOKEN_URL:return token if token is not None else {'return_code':0,'token':'synthetic'}
   self.assertEqual(url,CHART_URL); self.assertEqual(body['upd_stkpc_tp'],'0');self.assertEqual(headers['api-id'],'ka11081')
   return chart if chart is not None else answer()
  return probe('synthetic','synthetic',DAY,request),seen
 def test_ok(self):
  r,s=self.call();self.assertEqual(r['close'],3680);self.assertFalse(r['signalEligible']);self.assertEqual(s,[TOKEN_URL,CHART_URL])
 def test_ip(self):
  r,s=self.call(token={'return_code':3,'return_msg':'8050 synthetic'});self.assertEqual(r['detail'],'8050');self.assertEqual(s,[TOKEN_URL])
 def test_wrong_key(self):
  r,s=self.call(token={'return_code':3,'return_msg':'8001 synthetic'});self.assertEqual(r['detail'],'8001')
 def test_duplicate(self):
  with self.assertRaises(ValueError):self.call(answer([ROW,ROW]))
 def test_missing(self):
  with self.assertRaises(ValueError):self.call(answer([]))
 def test_ohlc(self):
  with self.assertRaises(ValueError):self.call(answer([dict(ROW,high_pric='20')]))
if __name__=='__main__':unittest.main()

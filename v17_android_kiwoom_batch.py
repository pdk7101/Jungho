#!/usr/bin/env python3
"""One-off six-symbol read-only Kiwoom closing-price validation; no persisted keys, no D1 writes."""
import datetime as dt
import getpass
import json
import re
import sys
import time
import urllib.request
import urllib.error
import warnings

TOKEN_URL = "https://api.kiwoom.com/oauth2/token"
CHART_URL = "https://api.kiwoom.com/api/dostk/chart"
SYMBOLS = ("329200", "0167B0", "469070", "0131V0", "455030", "278530")
REFERENCE_DAY = "20261222"
REFERENCE_CLOSES = dict(zip(SYMBOLS, (3680, 8380, 11090, 9380, 11500, 29130)))

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def post(url, body, headers=None):
    if url not in (TOKEN_URL, CHART_URL):
        raise ValueError("UNEXPECTED_DESTINATION")
    request = urllib.request.Request(url, data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json;charset=UTF-8", **(headers or {})}, method="POST")
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    with opener.open(request, timeout=20) as response:
        raw = response.read(2_000_001)
        if len(raw) > 2_000_000:
            raise ValueError("RESPONSE_TOO_LARGE")
        result = json.loads(raw)
        if not isinstance(result, dict):
            raise ValueError("INVALID_RESPONSE")
        return result

def rejected(body, stage):
    code = body.get("return_code")
    msg = str(body.get("return_msg", ""))
    # Only known diagnostic codes; never display upstream message or credentials.
    detail = next((v for v in ("8001", "8050") if re.search(r"(?<!\d)" + v + r"(?!\d)", msg)), None)
    return {"ok": False, "stage": stage, "code": code if type(code) is int else None, "detail": detail}

def positive(v, allow_zero=False):
    if not isinstance(v, str) or not re.fullmatch(r"[+-]?\d+" if not allow_zero else r"\d+", v):
        raise ValueError("INVALID_NUMERIC_FIELD")
    n = abs(int(v))
    if n > 9007199254740991 or (not allow_zero and n == 0):
        raise ValueError("INVALID_NUMERIC_FIELD")
    return n

def collect(app, secret, day, request=post, pause=time.sleep):
    token = request(TOKEN_URL, {"grant_type":"client_credentials","appkey":app,"secretkey":secret})
    if type(token.get("return_code")) is not int or token["return_code"] != 0:
        return rejected(token, "token")
    access = token.get("token")
    if not isinstance(access, str) or not access or re.search(r"\s", access):
        raise ValueError("INVALID_TOKEN_RESPONSE")
    bars = []
    for symbol in SYMBOLS:
        if bars:
            pause(1)
        result = chart(access, symbol, day, request)
        if not result["ok"]:
            return {**result, "symbol":symbol, "collected":len(bars), "expected":len(SYMBOLS)}
        bars.append(result)
    matches = sum(b["close"] == REFERENCE_CLOSES[b["symbol"]] for b in bars) if day == REFERENCE_DAY else None
    return {"ok":True,"date":day,"collected":len(bars),"expected":len(SYMBOLS),
            "referenceMatches":matches,"referenceDate":REFERENCE_DAY,"signalEligible":False,"bars":bars}

def chart(access, symbol, day, request):
    data = request(CHART_URL, {"stk_cd":symbol,"base_dt":day,"upd_stkpc_tp":"0"},
                   {"Authorization":"Bearer "+access,"api-id":"ka11081"})
    if type(data.get("return_code")) is not int or data["return_code"] != 0:
        return rejected(data, "chart")
    rows = data.get("result_list")
    if data.get("stk_cd") != symbol or not isinstance(rows, list) or len(rows)>1000:
        raise ValueError("INVALID_CHART_RESPONSE")
    matches = [r for r in rows if isinstance(r,dict) and r.get("dt")==day]
    if len(matches)!=1:
        raise ValueError("MISSING_OR_DUPLICATE_DATE")
    r=matches[0]
    o,h,l,c,v = (positive(r.get(k),k=="trde_qty") for k in ("open_pric","high_pric","low_pric","cur_prc","trde_qty"))
    if h < max(o,c) or l > min(o,c) or l > h:
        raise ValueError("INVALID_OHLC")
    return {"ok":True,"stage":"chart","symbol":symbol,"date":day,"open":o,"high":h,"low":l,"close":c,"volume":v,"signalEligible":False}

def main():
    if len(sys.argv)!=2 or not re.fullmatch(r"\d{8}",sys.argv[1]):
        print("Usage: python v17_android_kiwoom_batch.py YYYYMMDD"); return 1
    day = sys.argv[1]
    try:
        date = dt.datetime.strptime(day,"%Y%m%d").date()
    except ValueError:
        print("Invalid date."); return 1
    today = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date()
    if not re.fullmatch(r"\d{8}",day) or date>=today or date.weekday()>4:
        print("Use a completed weekday (YYYYMMDD) before today KST."); return 1
    if not sys.stdin.isatty():
        print("Use an interactive terminal."); return 1
    warnings.simplefilter("error", getpass.GetPassWarning)
    try:
        app=getpass.getpass("KIWOOM APP KEY: ")
        secret=getpass.getpass("KIWOOM APP SECRET: ")
        if not app or not secret or re.search(r"\s",app+secret):
            print("Check input."); return 1
        result=collect(app,secret,day)
        if not result["ok"]:
            print(json.dumps(result,ensure_ascii=True)); return 1
        print("DATE:",day)
        for bar in result["bars"]:
            print(bar["symbol"],"close:",bar["close"],"volume:",bar["volume"])
        print("COLLECTED:",str(result["collected"])+"/"+str(result["expected"]))
        if result["referenceMatches"] is not None:
            print("PC CLOSE MATCH:",str(result["referenceMatches"])+"/"+str(result["expected"]))
        print("CANDIDATE ONLY - no storage or trading signals.")
        return 0 if result["referenceMatches"] in (None,len(SYMBOLS)) else 1
    except urllib.error.HTTPError as e:
        print("HTTP_ERROR",e.code)
    except (urllib.error.URLError,TimeoutError):
        print("NETWORK_OR_TIMEOUT")
    except (ValueError,TypeError,getpass.GetPassWarning):
        print("INVALID_RESPONSE_OR_INPUT")
    except (KeyboardInterrupt,EOFError):
        print("CANCELLED")
    return 1

if __name__=="__main__":
    sys.exit(main())

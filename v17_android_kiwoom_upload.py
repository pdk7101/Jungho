#!/usr/bin/env python3
"""Manual candidate upload, using the already verified batch module. No key persistence."""
import datetime as dt
import getpass
import json
import re
import sys
import urllib.error
import urllib.request
import warnings
import v17_android_kiwoom_batch as batch

# Planned isolated Worker. Do not execute until the owner deploys preview mode.
URL = "https://jungho-kr-collector.pdk7101.workers.dev/collector/kr-candidate"
USER_AGENT = "Jungho-V17-Kiwoom-Collector/1.1"

def payload(result):
    if not result.get("ok") or result.get("collected") != len(batch.SYMBOLS) or result.get("referenceMatches") not in (None, len(batch.SYMBOLS)):
        raise ValueError("BATCH_NOT_VALID")
    return {"schema":"v17-kiwoom-mobile-candidate-1","date":result["date"],"bars":[{k:b[k] for k in ("symbol","date","open","high","low","close","volume")} for b in result["bars"]]}

def upload(body, token):
    if not re.fullmatch(r"[a-f0-9]{64}",token):
        raise ValueError("INVALID_COLLECTOR_KEY")
    req=urllib.request.Request(URL,data=json.dumps(body,separators=(",",":")).encode(),headers={"Content-Type":"application/json","Authorization":"Bearer "+token,"User-Agent":USER_AGENT},method="POST")
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),batch.NoRedirect())
    with opener.open(req,timeout=20) as response:
        raw=response.read(8193)
        if len(raw)>8192:
            raise ValueError("INVALID_RECEIPT")
        r=json.loads(raw)
    if not isinstance(r,dict) or r.get("ok") is not True or r.get("date")!=body["date"] or r.get("received")!=len(batch.SYMBOLS) or r.get("verified") is not False or r.get("signalEligible") is not False or r.get("mode") not in ("preview","candidate") or type(r.get("stored")) is not bool or r["stored"]!=(r["mode"]=="candidate"):
        raise ValueError("INVALID_RECEIPT")
    return {k:r[k] for k in ("mode","date","received","stored","signalEligible")}

def main():
    if len(sys.argv)!=2 or not re.fullmatch(r"\d{8}",sys.argv[1]) or not sys.stdin.isatty():
        print("Usage: python v17_android_kiwoom_upload.py YYYYMMDD (interactive)");return 1
    day=sys.argv[1]
    try:
        d=dt.datetime.strptime(day,"%Y%m%d").date()
        if d>=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).date() or d.weekday()>4:
            raise ValueError("INVALID_DATE")
        warnings.simplefilter("error",getpass.GetPassWarning)
        app=getpass.getpass("KIWOOM APP KEY: ")
        secret=getpass.getpass("KIWOOM APP SECRET: ")
        if not app or not secret or re.search(r"\s",app+secret):
            raise ValueError("INVALID_KEY")
        result=batch.collect(app,secret,day)
        if not result.get("ok"):
            print("COLLECTION_REJECTED",result.get("stage"),result.get("detail"));return 1
        body=payload(result)
        del app,secret
        token=getpass.getpass("COLLECTOR KEY (not Kiwoom key): ")
        if input("Send candidate bars to Cloudflare? Type YES: ")!="YES":
            print("CANCELLED");return 1
        print(json.dumps(upload(body,token),ensure_ascii=True))
        return 0
    except urllib.error.HTTPError as e:
        print("HTTP_ERROR",e.code)
    except (urllib.error.URLError,TimeoutError):
        print("NETWORK_OR_TIMEOUT")
    except (ValueError,TypeError,KeyError,getpass.GetPassWarning):
        print("INVALID_INPUT_OR_RESPONSE")
    except (KeyboardInterrupt,EOFError):
        print("CANCELLED")
    return 1
if __name__=="__main__":
    sys.exit(main())

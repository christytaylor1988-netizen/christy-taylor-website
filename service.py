"""MIDIum translation. Inference is local to this process. No access log,
request cache, analytics, input files, third-party text API or database."""
import os
os.environ['OMP_NUM_THREADS']='1'
os.environ['OPENBLAS_NUM_THREADS']='1'
os.environ['CT2_VERBOSE']='-1'
os.environ['CT2_USE_EXPERIMENTAL_PACKED_GEMM']='0'
import json, threading, time
from engine import translate, TARGETS
origins={'https://christytaylor.co.uk','https://www.christytaylor.co.uk'}
slot=threading.BoundedSemaphore(2)
lock=threading.Lock()
credit,updated=32000,time.monotonic()

def available(amount):
    global credit,updated
    with lock:
        now=time.monotonic()
        credit=min(32000,credit+(now-updated)*360)
        updated=now
        if credit<amount:return False
        credit-=amount
        return True

def app(env,start):
    origin=env.get('HTTP_ORIGIN')
    method=env['REQUEST_METHOD']
    path=env['PATH_INFO']
    headers=[('Content-Type','application/json; charset=utf-8'),('Cache-Control','no-store'),
             ('Vary','Origin'),('X-Content-Type-Options','nosniff'),('X-Robots-Tag','noindex, nofollow')]
    def reply(status,data=b'{}'):
        start(status,headers+[('Content-Length',str(len(data)))])
        return [data]
    if path in ('/','/healthz') and method in ('GET','HEAD'):
        return reply('200 OK',b'{"ready":true,"languages":7}')
    if path!='/d/translate' or env.get('QUERY_STRING'):
        return reply('404 Not Found')
    if origin not in origins:return reply('403 Forbidden')
    headers.extend([('Access-Control-Allow-Origin',origin),('Access-Control-Allow-Methods','POST, OPTIONS'),
                    ('Access-Control-Allow-Headers','Content-Type, Cache-Control, Pragma'),('Access-Control-Max-Age','3600')])
    if method=='OPTIONS':return reply('204 No Content',b'')
    if method!='POST':return reply('405 Method Not Allowed')
    if env.get('CONTENT_TYPE','').split(';')[0].lower()!='application/json':return reply('415 Unsupported Media Type')
    try:
        length=int(env.get('CONTENT_LENGTH') or '0')
        if not 0<length<=20000:raise ValueError()
        body=json.loads(env['wsgi.input'].read(length))
        text,source,target=body['text'],body['source'],body['target']
        if not isinstance(text,str) or not text.strip() or len(text)>2000 or source not in TARGETS+('en',) or target not in TARGETS:raise ValueError()
        text.encode('utf-8')
    except Exception:return reply('400 Bad Request')
    if not available(240+len(text.encode('utf-8'))*2) or not slot.acquire(False):
        return reply('429 Too Many Requests')
    try:
        output=translate(text,source,target)
        data=json.dumps({'text':output},ensure_ascii=False).encode('utf-8')
        return reply('200 OK',data)
    except Exception:
        return reply('503 Service Unavailable')
    finally:
        slot.release()

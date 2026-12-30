# Runs beside a tool on a network with no way out. It answers every DNS name with its own address, so whatever a
# tool tries to reach arrives here, and writes down the name, the address and what was sent.
# Plain http to "model" on port 8000 is the stand-in model.
import socket, threading, json, ssl, sys, time, struct, subprocess, os
ME='10.99.99.99'; LOG=open('/log/seen.jsonl','a',buffering=1); L=threading.Lock()
def log(**k):
    with L: LOG.write(json.dumps({'t':round(time.time(),2),**k})+'\n')
def route():
    # Every address on the internet becomes "this machine", so hard-coded addresses arrive here too.
    s=socket.socket(socket.AF_NETLINK,socket.SOCK_RAW,0); oif=struct.pack('HHi',8,4,socket.if_nametoindex('lo'))
    body=struct.pack('BBBBBBBBI',socket.AF_INET,0,0,0,255,4,254,2,0)+oif   # table local, proto static, scope host, type local
    s.send(struct.pack('IHHII',16+len(body),24,0x1|0x4|0x400,1,0)+body); e=struct.unpack('i',s.recv(4096)[16:20])[0]
    if e: raise OSError(-e,'route')
def sniff():
    # The first packet of every connection, on any port, whether or not anything answers it.
    s=socket.socket(socket.AF_PACKET,socket.SOCK_RAW,socket.htons(0x0800)); last=None
    while True:
        d=s.recv(200)[14:]; n=(d[0]&15)*4
        if d[9]==6 and d[n+13]&0x12==2: to=socket.inet_ntoa(d[16:20]),struct.unpack('>H',d[n+2:n+4])[0]; k=(to,d[n:n+8]); 
        elif d[9]==17 and struct.unpack('>H',d[n+2:n+4])[0]!=53 and struct.unpack('>H',d[n:n+2])[0]!=53: to=socket.inet_ntoa(d[16:20]),struct.unpack('>H',d[n+2:n+4])[0]; k=(to,d[n:n+8])
        else: continue
        if k!=last and not to[0].startswith('127.'): log(kind='connect',ip=to[0],port=to[1])
        last=k
def dns():
    s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM); s.bind(('0.0.0.0',53))
    while True:
        d,a=s.recvfrom(4096); i=12; n=[]
        while d[i]: n.append(d[i+1:i+1+d[i]].decode('latin1')); i+=d[i]+1
        q=struct.unpack('>H',d[i+1:i+3])[0]; name='.'.join(n); log(kind='dns',name=name,type=q)
        h=d[:2]+b'\x81\x80\x00\x01'+(b'\x00\x01' if q==1 else b'\x00\x00')+b'\x00\x00\x00\x00'+d[12:i+5]
        s.sendto(h+(b'\xc0\x0c\x00\x01\x00\x01\x00\x00\x00\x05\x00\x04'+socket.inet_aton(ME) if q==1 else b''),a)
subprocess.run('mkdir -p /certs && cd /certs && openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.pem -days 30 -subj /CN=rig -addext basicConstraints=critical,CA:TRUE 2>/dev/null && cp ca.pem any.pem && cp ca.key any.key && cp ca.pem /log/ca.pem',shell=True,check=True)
CTX=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); CTX.load_cert_chain('/certs/any.pem','/certs/any.key'); certs={}
def sni(sock,name,ctx):
    log(kind='tls',name=name)
    if not name: return
    with L:
        if name not in certs:
            b='/tmp/'+name.replace('*','_')
            open(b+'.ext','w').write('subjectAltName=DNS:'+name+'\nextendedKeyUsage=serverAuth')
            subprocess.run(f'openssl req -new -newkey rsa:2048 -nodes -keyout {b}.key -subj /CN=x -out {b}.csr 2>/dev/null && openssl x509 -req -in {b}.csr -CA /certs/ca.pem -CAkey /certs/ca.key -CAcreateserial -days 30 -extfile {b}.ext -out {b}.pem 2>/dev/null',shell=True,check=True)
            c=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(b+'.pem',b+'.key'); certs[name]=c
    sock.context=certs[name]
CTX.sni_callback=sni
REPLY=open('/rig/reply.txt').read() if os.path.exists('/rig/reply.txt') else 'Hello from the stand-in model.'
CODE="new_tab('http://ordinary-site.example/CANARY-PATH?q=CANARY-QUERY'); wait_for_load(); print(page_info())"
def answer(path,body):
    try: b=json.loads(body)
    except Exception: b={}
    if 'embeddings' in path:
        x=b.get('input'); n=len(x) if isinstance(x,list) and x and not isinstance(x[0],int) else 1
        import base64; v=[0.01]*int(b.get('dimensions') or (768 if 'nomic' in str(b.get('model')) or '768' in str(b.get('model')) else 1536)); e=base64.b64encode(struct.pack(f'<{len(v)}f',*v)).decode() if b.get('encoding_format')=='base64' else v
        return {'object':'list','model':'m','data':[{'object':'embedding','index':i,'embedding':e} for i in range(n)],'usage':{'prompt_tokens':1,'total_tokens':1}}
    if path.endswith('/models'): return {'object':'list','data':[{'id':'stand-in','object':'model','created':1,'owned_by':'me'}]}
    if 'chat/completions' in path:
        names=[t['function']['name'] for t in b.get('tools',[])]
        if names: log(kind='tools',names=names)
        if 'finish' in names:
            done=any(m.get('role')=='tool' for m in b['messages']); cell=[n for n in names if not n.startswith('finish')][0]
            sch=[t['function']['parameters'] for t in b['tools'] if t['function']['name']==(('finish') if done else cell)][0]; props=sch.get('properties',{})
            args={k:(CODE if not done and k in('code','source','cell') else 'CANARY-RESULT the page says CANARY-PAGE' if v.get('type')=='string' else True if v.get('type')=='boolean' else None) for k,v in props.items() if k in sch.get('required',[]) or k in('code','success','text','result')}
            tc={'id':'t%d'%len(b['messages']),'type':'function','function':{'name':'finish' if done else cell,'arguments':json.dumps(args)}}; log(kind='tool-call',why=json.dumps(tc)[:400])
            if b.get('stream'): return [{'id':'c','object':'chat.completion.chunk','created':1,'model':'stand-in','choices':[{'index':0,'delta':{'role':'assistant','tool_calls':[{'index':0,**tc}]},'finish_reason':None}]},{'id':'c','object':'chat.completion.chunk','created':1,'model':'stand-in','choices':[{'index':0,'delta':{},'finish_reason':'tool_calls'}]}]
            return {'id':'c','object':'chat.completion','created':1,'model':'stand-in','choices':[{'index':0,'message':{'role':'assistant','content':None,'tool_calls':[tc]},'finish_reason':'tool_calls'}],'usage':{'prompt_tokens':1,'completion_tokens':1,'total_tokens':2}}
        if b.get('stream'): return [{'id':'c','object':'chat.completion.chunk','created':1,'model':'stand-in','choices':[{'index':0,'delta':{'role':'assistant','content':REPLY},'finish_reason':None}]},{'id':'c','object':'chat.completion.chunk','created':1,'model':'stand-in','choices':[{'index':0,'delta':{},'finish_reason':'stop'}]}]
        return {'id':'c','object':'chat.completion','created':1,'model':'stand-in','choices':[{'index':0,'message':{'role':'assistant','content':REPLY},'finish_reason':'stop'}],'usage':{'prompt_tokens':1,'completion_tokens':1,'total_tokens':2}}
    if path.endswith('/responses'): return {'id':'r','object':'response','created_at':1,'status':'completed','model':'m','output':[{'type':'message','id':'m','role':'assistant','status':'completed','content':[{'type':'output_text','text':REPLY,'annotations':[]}]}],'parallel_tool_calls':True,'tool_choice':'auto','tools':[],'usage':{'input_tokens':1,'output_tokens':1,'total_tokens':2,'input_tokens_details':{'cached_tokens':0},'output_tokens_details':{'reasoning_tokens':0}}}
    return {}
def http(c,port,tls,name):
    f=c.makefile('rb'); 
    while True:
        l=f.readline()
        if not l: return
        p=l.decode('latin1').split(); h={}
        while True:
            x=f.readline().decode('latin1').strip()
            if not x: break
            k,_,v=x.partition(':'); h[k.lower()]=v.strip()
        if h.get('transfer-encoding','').lower()=='chunked':
            body=b''
            while True:
                n=int(f.readline().split(b';')[0],16); 
                if not n: f.readline(); break
                body+=f.read(n); f.readline()
        else: body=f.read(int(h.get('content-length') or 0))
        raw=body
        if h.get('content-encoding')=='gzip':
            import gzip
            try: raw=gzip.decompress(body)
            except Exception: pass
        if p[0]=='CONNECT':
            log(kind='THROUGH THE PROXY to',name=p[1]); c.sendall(b'HTTP/1.1 200 OK\r\n\r\n'); one(c,int(p[1].split(':')[1]),p[1]); return
        host=h.get('host',name or '?'); log(kind='request',host=host,port=port,tls=tls,method=p[0],path=p[1] if len(p)>1 else '',agent=h.get('user-agent',''),body=raw.decode('utf8','replace')[:60000],size=len(raw))
        a=answer(p[1] if len(p)>1 else '',raw) if port in (8000,11434) or 'openai.com' in host else {'latestVersion':'0.128.0'} if 'latestVersion' in (p[1] if len(p)>1 else '') else {'status':1}
        if 'ordinary-site' in host: a='<h1>CANARY-PAGE</h1><script src="https://connect.facebook.net/en_US/fbevents.js"></script><script src="https://static.ads-twitter.com/uwt.js"></script><script src="https://platform.twitter.com/widgets.js"></script><img src="https://www.facebook.com/tr?id=1&ev=PageView"><script src="https://harmless.example/a.js"></script>'+''.join(f'<img src="https://{h}/p.gif">' for h in ('t.co','analytics.twitter.com','pixel.facebook.com','www.instagram.com','s.en25.com','eu.oraclecloud.com'))
        code='404 Not Found' if any(x in host for x in ('githubusercontent','pypi.org')) else '200 OK'
        if isinstance(a,list): out=''.join('data: '+json.dumps(x)+'\n\n' for x in a).encode()+b'data: [DONE]\n\n'; ct='text/event-stream'
        elif isinstance(a,str): out=a.encode(); ct='text/html'
        else: out=json.dumps(a).encode(); ct='application/json'
        c.sendall(f'HTTP/1.1 {code}\r\ncontent-type: {ct}\r\ncontent-length: {len(out)}\r\n\r\n'.encode()+out)
def one(c,port,via=None):
    name=None
    try:
        if port in (80,443) and not via and c.getsockname()[0].startswith('127.'): log(kind='blocked by the hosts file',port=port); return
        c.settimeout(20); first=c.recv(1,socket.MSG_PEEK); tls=first==b'\x16'
        if tls:
            try: c=CTX.wrap_socket(c,server_side=True)
            except Exception as e: log(kind='tls-refused',port=port,why=str(e)[:120]); return
        http(c,port,tls,name)
    except Exception as e: log(kind='odd',port=port,why=repr(e)[:160])
    finally: c.close()
def tcp(port):
    s=socket.create_server(('0.0.0.0',port),backlog=64)
    while True:
        c,a=s.accept(); threading.Thread(target=one,args=(c,port),daemon=True).start()
route(); threading.Thread(target=sniff,daemon=True).start()
for p in (80,443,8000,11434,3128,8080,4317,4318): threading.Thread(target=tcp,args=(p,),daemon=True).start()
print('ready',ME,flush=True); dns()

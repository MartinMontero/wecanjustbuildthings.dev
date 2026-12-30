# Every place in the installed Python that can open a connection, by package: parsed, not grepped.
import ast,sys,os,collections,re
root=sys.argv[1]; mods={'httpx','requests','urllib','urllib3','aiohttp','socket','websockets','websocket','http','grpc','smtplib','ftplib','httpcore','ssl','asyncio','httpx2','niquests','curl_cffi','subprocess'}
by=collections.defaultdict(lambda:collections.Counter()); files=collections.defaultdict(set); bad=0;n=0
for d,_,fs in os.walk(root):
    for f in fs:
        if not f.endswith('.py'): continue
        p=os.path.join(d,f); r=os.path.relpath(p,root); pk=r.split(os.sep)[0]; n+=1
        try: t=ast.parse(open(p,encoding='utf8',errors='replace').read())
        except Exception: bad+=1; continue
        imp=set()
        for x in ast.walk(t):
            if isinstance(x,ast.Import): imp|={a.name.split('.')[0] for a in x.names}
            elif isinstance(x,ast.ImportFrom) and x.module and not x.level: imp.add(x.module.split('.')[0])
        hit=imp&(mods-{'ssl','asyncio'})
        src=open(p,encoding='utf8',errors='replace').read()
        if re.search(r'asyncio\.open_connection|create_connection\(|\.connect\(|urlopen|create_datagram_endpoint',src): hit.add('CONNECT')
        for h in hit: by[pk][h]+=1; files[pk].add(r)
print('python files',n,'unparsed',bad)
for k in sorted(by): print(k,dict(by[k]))
so=[os.path.relpath(os.path.join(d,f),root) for d,_,fs in os.walk(root) for f in fs if f.endswith('.so')]
print('compiled:',collections.Counter(s.split(os.sep)[0] for s in so))

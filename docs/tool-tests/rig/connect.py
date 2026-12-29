# The lines that open a connection in the packages named: calls, not mentions.
import ast,os,sys
root=sys.argv[1]; W={'urlopen','Request','Session','Client','AsyncClient','create_connection','open_connection','connect','OpenAI','AsyncOpenAI','AzureOpenAI','AsyncAzureOpenAI','Posthog','AsyncHTTPProvider','post','request','stream','websocket_connect','ServerProxy','HTTPSConnection','HTTPConnection','PoolManager','Redis','boto3','insecure_channel','secure_channel','build_opener','urlretrieve','Popen','run'}
M={'requests','httpx','httpx2','urllib','socket','websockets','aiohttp','subprocess','http','request','client','posthog','ollama'}
for pk in sys.argv[2:]:
    for d,_,fs in os.walk(os.path.join(root,pk)):
        for f in sorted(fs):
            if not f.endswith('.py'): continue
            p=os.path.join(d,f); src=open(p,encoding='utf8',errors='replace').read(); L=src.splitlines()
            for x in ast.walk(ast.parse(src)):
                if isinstance(x,ast.Call):
                    g=x.func; nm=g.attr if isinstance(g,ast.Attribute) else getattr(g,'id','')
                    base=ast.unparse(g.value).split('.')[-1] if isinstance(g,ast.Attribute) else ''
                    if (nm in W and (not base or base in M)) or base in('requests','httpx','httpx2'): print(f'{os.path.relpath(p,root)}:{x.lineno}: {L[x.lineno-1].strip()[:110]}')

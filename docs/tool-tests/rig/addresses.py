# Every address of the five companies in every installed package: Python text (help text left out) and any other file.
import ast,os,re,sys,collections
B=re.compile(r'(?<![\w@-])((?:[\w*-]+\.)*(?:openai\.com|openai\.azure\.com|chatgpt\.com|oaistatic\.com|oaiusercontent\.com|openaipublic[\w.]*|x\.ai|grok\.com|twitter\.com|twimg\.com|(?:api|ads|www)\.x\.com|facebook\.(?:com|net)|fbcdn\.net|instagram\.com|whatsapp\.(?:com|net)|threads\.net|meta\.(?:com|ai)|llama\.com|oculus\.com|mapillary\.com|oracle\.com|oraclecloud\.com|fbaipublicfiles\.com))(?![\w-])',re.I)
root=sys.argv[1]; out=collections.defaultdict(lambda:collections.defaultdict(set)); n=bad=0
for d,_,fs in os.walk(root):
    if '__pycache__' in d: continue
    for f in fs:
        p=os.path.join(d,f); rel=os.path.relpath(p,root); top=rel.split(os.sep)[0]
        if top.endswith('.dist-info'): continue
        n+=1
        if f.endswith('.py'):
            try: t=ast.parse(open(p,encoding='utf8',errors='replace').read())
            except Exception: bad+=1; continue
            help_=set()
            for x in ast.walk(t):
                if isinstance(x,ast.Expr) and isinstance(x.value,ast.Constant): help_.add(id(x.value))
            for x in ast.walk(t):
                if isinstance(x,ast.Constant) and isinstance(x.value,(str,bytes)) and id(x) not in help_:
                    s=x.value if isinstance(x.value,str) else x.value.decode('latin1')
                    for m in B.findall(s): out[top][m.lower()].add(f'{rel}:{x.lineno}')
        else:
            for m in B.findall(open(p,'rb').read().decode('latin1')): out[top][m.lower()].add(rel)
print('files',n,'unreadable',bad)
for top in sorted(out):
    for h,w in sorted(out[top].items()): print(f'{top:22} {h:42} {len(w):3} {" ".join(sorted(w)[:4])}'[:230])

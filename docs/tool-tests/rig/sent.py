import json,sys,re
n,h=sys.argv[1:3]; k=int(sys.argv[3]) if len(sys.argv)>3 else 2500
for l in open(f'log/{n}/seen.jsonl'):
    r=json.loads(l)
    if r['kind']=='request' and h in r['host']: print('>>',n,r['method'],r['host'],r['path'][:100],'canary:',sorted(set(re.findall(r'(?i)canary[-_\w]*',r['body']))),'\n',r['body'][:k])

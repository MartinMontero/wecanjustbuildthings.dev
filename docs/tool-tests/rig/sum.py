import json,sys,collections
for n in sys.argv[1:]:
    c=collections.OrderedDict(); 
    for l in open(f'log/{n}/seen.jsonl'):
        r=json.loads(l); k={'dns':lambda:('looked up',r['name']),'tls':lambda:('secure connection to',r['name']),'request':lambda:('SENT',r['method'],r['host'],r['path'][:90],f"port {r['port']}"),'THROUGH THE PROXY to':lambda:('THROUGH THE PROXY to',r['name']),'connect':lambda:('packet',r['ip'],r['port']) }.get(r['kind'],lambda:(r['kind'],r.get('why')))()
        if k[0]=='packet' and k[1]=='10.99.99.99' and k[2] in(80,443,8000,3128,11434): continue
        c[k]=c.get(k,0)+1
    print('==',n); [print('  ',v,'x',*k) for k,v in c.items()]

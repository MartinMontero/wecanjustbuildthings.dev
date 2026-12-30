import os,sys
mode=sys.argv[1]
from mem0 import Memory
if mode=='default': m=Memory()
else: m=Memory.from_config({'llm':{'provider':'openai','config':{'model':'stand-in','openai_base_url':'http://model:8000/v1','api_key':'x'}},'embedder':{'provider':'openai','config':{'model':'e','openai_base_url':'http://model:8000/v1','api_key':'x'}}})
def t(n,f):
    try: print(n,str(f())[:300])
    except Exception as e: print(n,'ERR',repr(e)[:300])
t('add',lambda:m.add('CANARY-MEMORY my name is Zed',user_id='canary-user',infer=False))
t('add-infer',lambda:m.add('CANARY-INFER I like tea',user_id='canary-user'))
t('search',lambda:m.search('CANARY-QUERY tea',filters={'user_id':'canary-user'}))
t('all',lambda:m.get_all(filters={'user_id':'canary-user'}))

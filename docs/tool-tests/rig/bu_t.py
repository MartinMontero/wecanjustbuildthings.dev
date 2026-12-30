import sys,asyncio
from browser_use import Agent,Browser,ChatOpenAI
kw={}
if sys.argv[1]!='default': kw=dict(llm=ChatOpenAI('stand-in',base_url='http://model:8000/v1',api_key='x'),browser=Browser(cdp_url='http://127.0.0.1:9222'))
try:
    r=Agent('CANARY-TASK find the price',**kw).run_sync(); print('RESULT',r.final_result(),r.errors() if hasattr(r,'errors') else '')
except Exception as e: print('ERR',type(e).__name__,str(e)[:600])

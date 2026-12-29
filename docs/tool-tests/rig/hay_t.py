import sys
from haystack import Pipeline
from haystack.components.generators.chat import OpenAIChatGenerator
from haystack.dataclasses import ChatMessage
from haystack.utils import Secret
kw={} if sys.argv[1]=='default' else dict(api_base_url='http://model:8000/v1',api_key=Secret.from_token('x'),model='stand-in')
p=Pipeline(); p.add_component('canary_component',OpenAIChatGenerator(**kw))
try: print(p.run({'canary_component':{'messages':[ChatMessage.from_user('CANARY-PROMPT hello')]}}))
except Exception as e: print('ERR',repr(e)[:300])

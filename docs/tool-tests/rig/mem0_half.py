from mem0 import Memory
m=Memory.from_config({'llm':{'provider':'openai','config':{'model':'stand-in','openai_base_url':'http://model:8000/v1','api_key':'x'}}})
print(m.add('CANARY-HALF my name is Zed',user_id='u',infer=False))

print(memory.llm.client.base_url, memory.embedding_model.client.base_url)
print(str(memory.add("CANARY-MEMORY", user_id="u", infer=False))[:90])
print(str(memory.add("CANARY-INFER", user_id="u"))[:90])
print(str(memory.search("CANARY-Q", filters={"user_id": "u"}))[:140])

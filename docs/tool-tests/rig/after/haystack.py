print(llm.client.base_url)
from haystack.components.query import QueryExpander
from haystack.components.embedders import OpenAITextEmbedder
print(QueryExpander().run(query="CANARY-EXPAND"))
print(len(OpenAITextEmbedder().run(text="CANARY")["embedding"]))

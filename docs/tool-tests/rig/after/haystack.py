print(llm.client.base_url)
from haystack.components.query import QueryExpander
from haystack.components.embedders import OpenAITextEmbedder
print(QueryExpander().run(query="CANARY-EXPAND"))
print(len(OpenAITextEmbedder().run(text="CANARY")["embedding"]))
from haystack import Document
from haystack.components.evaluators import FaithfulnessEvaluator
from haystack.components.rankers import LLMRanker
print(LLMRanker(raise_on_failure=False).run(query="CANARY-RANK", documents=[Document(content="CANARY-DOC"), Document(content="other")]).keys())
print(FaithfulnessEvaluator(raise_on_failure=False).run(questions=["CANARY-Q"], contexts=[["CANARY-C"]], predicted_answers=["CANARY-A"]).keys())

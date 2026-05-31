"""Knowledge-graph extraction.

One LLM call turns a document into a graph of entities (concepts, methods,
technologies, datasets, authors, topics) and the relationships between them.
Results are cached per document so re-opening the graph costs no API calls.
"""

from __future__ import annotations

import json
import re

from utils import config

_MAX_CHARS = 20000

# Node categories we ask the model to use. The frontend colours by these.
_TYPES = ["concept", "method", "technology", "dataset", "author", "topic", "metric"]

_cache: dict[str, dict] = {}


def clear_cache() -> None:
    _cache.clear()


def _extract_json_obj(raw: str):
    fenced = re.search(r"```(?:json)?\s*(.*?)```", raw, re.DOTALL)
    candidate = fenced.group(1) if fenced else raw
    match = re.search(r"\{.*\}", candidate, re.DOTALL)
    if not match:
        return None
    try:
        return json.loads(match.group(0))
    except json.JSONDecodeError:
        return None


def build_graph(doc_name: str, text: str, *, max_nodes: int = 16) -> dict:
    """Return {nodes: [{id,label,type}], edges: [{source,target,label}]}.

    Cached by document name.
    """
    if doc_name in _cache:
        return _cache[doc_name]

    prompt = (
        "Extract a knowledge graph from the document below. Identify the most "
        f"important entities (at most {max_nodes}) and how they relate.\n"
        "Respond with ONLY a JSON object with this exact shape:\n"
        '{\n'
        '  "nodes": [{"id": "short_unique_id", "label": "Readable Name", '
        f'"type": one of {_TYPES}}}],\n'
        '  "edges": [{"source": "id", "target": "id", "label": "relationship"}]\n'
        '}\n'
        "Rules: every edge's source/target MUST match a node id. Keep labels "
        "short (1-4 words). Relationship labels are a verb phrase like 'uses', "
        "'improves', 'evaluated on', 'based on'. Focus on the paper's core "
        "ideas. No text outside the JSON.\n\n"
        f"DOCUMENT:\n{text[:_MAX_CHARS]}"
    )
    raw = config.generate(prompt, temperature=0.3)
    data = _extract_json_obj(raw) or {}

    nodes_in = data.get("nodes", []) if isinstance(data, dict) else []
    edges_in = data.get("edges", []) if isinstance(data, dict) else []

    # Sanitise: keep valid nodes, dedupe ids, then keep only edges that link
    # two known nodes. This guards against the model inventing dangling ids.
    nodes: list[dict] = []
    seen: set[str] = set()
    for n in nodes_in:
        if not isinstance(n, dict):
            continue
        nid = str(n.get("id", "")).strip()
        label = str(n.get("label", "")).strip() or nid
        ntype = str(n.get("type", "concept")).strip().lower()
        if ntype not in _TYPES:
            ntype = "concept"
        if nid and nid not in seen:
            seen.add(nid)
            nodes.append({"id": nid, "label": label, "type": ntype})

    edges: list[dict] = []
    edge_seen: set[tuple] = set()
    for e in edges_in:
        if not isinstance(e, dict):
            continue
        s = str(e.get("source", "")).strip()
        t = str(e.get("target", "")).strip()
        label = str(e.get("label", "")).strip()
        if s in seen and t in seen and s != t and (s, t) not in edge_seen:
            edge_seen.add((s, t))
            edges.append({"source": s, "target": t, "label": label})

    result = {"nodes": nodes, "edges": edges}
    _cache[doc_name] = result
    return result

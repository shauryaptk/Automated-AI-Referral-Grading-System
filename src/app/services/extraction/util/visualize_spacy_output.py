from medspacy.visualization import visualize_ent
from spacy.tokens import Doc
from IPython.display import HTML
from spacy import displacy

def visualize_doc_output(doc: Doc):
    try:
        html = visualize_ent(doc, jupyter=False, return_html=True)
        if isinstance(html, str):
            return html
        if isinstance(html, HTML):
            return html.data
    except TypeError:
        pass

    res = visualize_ent(doc, jupyter=False)
    if isinstance(res, HTML):
        return res.data

    return displacy.render(doc, style="ent", page=True)
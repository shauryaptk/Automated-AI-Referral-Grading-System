from medspacy.visualization import visualize_ent
from spacy.tokens import Doc
from IPython.display import HTML
from spacy import displacy

def visualize_doc_output(doc: Doc):
    """
    This function attempts to visualize named entities in a spaCy Doc object using multiple
    rendering strategies. It first tries MedSpaCy's visualization, then falls back to standard
    spaCy displacy rendering if needed. Handles various return types from visualization libraries.
    """
    try:
        # Attempt to use MedSpaCy's visualization with HTML return option
        html = visualize_ent(doc, jupyter=False, return_html=True)
        # Handle string return type directly
        if isinstance(html, str):
            return html
        # Extract data from IPython HTML object if returned
        if isinstance(html, HTML):
            return html.data
    except TypeError:
        # Silently handle TypeError from incompatible parameter combinations
        pass

    # Retry MedSpaCy visualization without return_html parameter
    res = visualize_ent(doc, jupyter=False)
    if isinstance(res, HTML):
        return res.data

    # Final fallback: use standard spaCy displacy renderer
    return displacy.render(doc, style="ent", page=True)
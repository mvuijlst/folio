"""Where a book's details came from (works.js: SOURCED, docs/using.md "Where details come from").

An edition says it of its publisher, date, pages and language in `from` ({"pages": "kb"}), a
book of its original language and categories in `workFrom`. "you" is a value set by hand, or
taken away by hand: no job fills it again until it is unlocked on the book's page.
"""

YOU = 'you'


def may_fill(record, key, field='from'):
    """Whether a job may fill `key` of `record` (an edition, or a book with field='workFrom'):
    only when it is empty and not left empty by hand."""
    if not isinstance(record, dict):
        return False
    if record.get(key) not in (None, '', 0, []):
        return False
    return (record.get(field) or {}).get(key) != YOU if isinstance(record.get(field), dict) else True


def set_by_hand(record, key, field='from'):
    """Whether `key` of `record` was set (or cleared) by hand."""
    return isinstance(record, dict) and isinstance(record.get(field), dict) and record[field].get(key) == YOU


def came_from(record, key, source, field='from'):
    """Notes that `key` of `record` now holds what `source` said."""
    sources = record.get(field)
    if not isinstance(sources, dict):
        sources = {}
    record[field] = {**sources, key: source}

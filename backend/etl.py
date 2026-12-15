"""Read CSV on stdin. Emit normalized candidates with spreadsheet row numbers."""
import csv
import io
import json
import sys
import pandas as pd

def normalize(raw):
    records = list(csv.reader(io.StringIO(raw), strict=True))
    headers = [s.strip().lower() for s in records[0]]
    if len(headers)!=len(set(headers)) or any(len(r)!=len(headers) for r in records[1:]):
        raise ValueError('Duplicate columns or inconsistent row lengths')
    table = pd.read_csv(io.StringIO(raw), dtype=str, keep_default_na=False, index_col=False)
    table.columns = table.columns.str.strip().str.lower()
    columns = ['company', 'name', 'email', 'value', 'action', 'due']
    if not set(columns).issubset(table.columns) or len(table)>500 or not len(table):
        raise ValueError('Use the template with 1–500 rows.')
    table = table[columns].apply(lambda col: col.str.strip())
    table['email'] = table.email.str.lower()
    # Accept day-first exports without guessing the order of day and month.
    deadlines = table.due.str.replace(
        r'^(\d{2})-(\d{2})-(\d{4}) ', r'\3-\2-\1 ', regex=True
    )
    dates = pd.to_datetime(deadlines, format='%Y-%m-%d %H:%M', errors='coerce')
    table['due'] = dates.dt.tz_localize('Asia/Kolkata').dt.tz_convert('UTC').dt.strftime('%Y-%m-%dT%H:%M:%SZ').fillna('')
    return table.to_dict(orient='records')

if __name__ == '__main__':
    try:
        print(json.dumps(normalize(sys.stdin.buffer.read().decode('utf-8-sig'))))
    except Exception:
        print('null')

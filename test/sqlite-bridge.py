import sys, json, sqlite3
conn = sqlite3.connect(':memory:')
conn.row_factory = sqlite3.Row
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    req = json.loads(line)
    try:
        op = req['op']
        if op == 'exec':
            conn.executescript(req['sql'])
            conn.commit()
            out = {'ok': True}
        elif op == 'drop':
            for t in req['tables']:
                conn.execute('DROP TABLE ' + t)
            conn.commit()
            out = {'ok': True}
        else:
            cur = conn.execute(req['sql'], req.get('params', []))
            if op == 'all':
                out = {'ok': True, 'rows': [dict(r) for r in cur.fetchall()]}
            elif op == 'get':
                row = cur.fetchone()
                out = {'ok': True, 'row': dict(row) if row else None}
            else:
                conn.commit()
                out = {'ok': True, 'changes': cur.rowcount}
    except Exception as e:
        out = {'ok': False, 'error': str(e)}
    sys.stdout.write(json.dumps(out) + '\n')
    sys.stdout.flush()

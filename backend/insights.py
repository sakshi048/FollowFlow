"""Personal/team CRM analytics. JSON in and out. Monetary sums are in paise internally."""
import json
import re
import sys
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from decimal import Decimal

IST = timezone(timedelta(hours=5, minutes=30))

def timestamp(s):
    return datetime.fromisoformat(s.replace('Z', '+00:00')).astimezone(IST)

def money(n):
    return int(Decimal(str(n or 0)) * 100)

def identifiers(row):
    email = (row.get('email') or '').strip().casefold()
    phone = re.sub(r'\D', '', row.get('phone') or '')
    if len(phone) == 12 and phone.startswith('91'):
        phone = phone[2:]
    if re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+', email):
        yield 'Email', email
    if 7 <= len(phone) <= 15:
        yield 'Phone', phone

def analyze(data):
    now = timestamp(data['now'])
    staff = {p['id']: dict(name=p['name'], leads=0, won=0, booked=0, overdue=0,
                           tasks=0, completed=0, tickets=0, resolved=0) for p in data['staff']}
    groups = defaultdict(list)
    for customer in data['customers']:
        for token in identifiers(customer):
            groups[token].append(dict(id=customer['id'], name=customer['company'] or customer['name'] or 'Customer'))
    matches = [dict(field=k[0], records=rows) for k, rows in groups.items() if len(rows)>1]
    booked = defaultdict(int)
    scores = []
    lost = risk = missing = 0
    for lead in data['leads']:
        person = staff[lead['ownerId']]
        person['leads'] += 1
        value = money(lead['value'])
        if lead['stage']=='Won':
            person['won'] += 1
            amount = money(lead['booked'])
            person['booked'] += amount
            booked[timestamp(lead['wonAt']).strftime('%Y-%m')] += amount
            continue
        if lead['stage']=='Lost':
            lost += value
            continue
        pending = [a for a in lead['actions'] if not a['completed'] and not a['cancelled']]
        outcomes = [a['outcome'] for a in lead['actions'] if a['completed']]
        overdue = any(timestamp(a['due'])<now for a in pending)
        if overdue:
            risk += value
            person['overdue'] += 1
        if not pending:
            missing += value
        score = 10*len(list(identifiers(lead))) + 20*(value>=10000000)
        score += 20*any(o in ('Interested','Meeting Scheduled','Proposal Requested','Call Back Later') for o in outcomes)
        score += 25*('Meeting Scheduled' in outcomes) + 15*('Proposal Requested' in outcomes)
        score -= 20*(outcomes.count('No Response')>=2)
        scores.append(dict(company=lead['company'],value=value/100,score=max(0,min(score,100)),
                           flag='Overdue' if overdue else 'Scheduled' if pending else 'No follow-up'))
    for row in data['tasks']:
        p = staff[row['ownerId']]
        p['tasks'] += 1
        p['completed'] += row['status']=='Done'
    for row in data['tickets']:
        p = staff[row['ownerId']]
        p['tickets'] += 1
        p['resolved'] += bool(row['resolved'])
    for p in staff.values():
        p['booked'] /= 100
    cursor = now.replace(day=1)
    series = []
    for _ in range(12):
        cursor = (cursor-timedelta(days=1)).replace(day=1)
        key = cursor.strftime('%Y-%m')
        series.insert(0, dict(month=key,amount=booked.get(key,0)/100))
    # Conservative minimum: six consecutive, fully elapsed months with positive bookings.
    recent = [s['amount'] for s in series[-6:]]
    forecast = round(sum(recent[-3:])/3,2) if min(recent)>0 else None
    return dict(generated=data['now'], overdue=risk/100, missing=missing/100, lost=lost/100,
                booked=sum(booked.values())/100, matches=matches, performance=list(staff.values()),
                scores=sorted(scores,key=lambda x:-x['score']), series=series, forecast=forecast)

if __name__=='__main__':
    print(json.dumps(analyze(json.load(sys.stdin.buffer)), ensure_ascii=True, allow_nan=False))

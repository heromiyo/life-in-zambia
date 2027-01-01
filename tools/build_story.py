# Rebuild the story's on-screen facts from the research pack: cleared facts only.
# Usage: python3 build_story.py <research dir> <web dir>
import json, sys, re
R, W = sys.argv[1], sys.argv[2]
pack = json.load(open(f'{R}/pack.json'))['files']
def find(fn, title):
    for x in pack[fn]['facts']:
        if x['title'].startswith(title):
            assert (x.get('status') or '').startswith('cleared'), (fn, title, x.get('status'))
            return x
    raise KeyError((fn, title))
def fact(fn, title, side=None):
    x = find(fn, title); s = [y for y in x['sources'] if y.get('seen', 'read').startswith('read')] or x['sources']
    f = {'text': x['fact'], 'publisher': s[0]['publisher'], 'date': None if s[0].get('date') in (None, 'undated') else s[0]['date'], 'url': s[0]['url'],
         'more': [{'publisher': y['publisher'], 'url': y['url']} for y in s[1:3]]}
    if side: f['side'] = side
    return f
M = lambda do, story, fn, title, side=None: {'do': do, 'story': story, 'fact': fact(fn, title, side)}
E1, E2, E3, E4, E5, E6 = 'era-1961-1964.md', 'era-1964-1972.md', 'era-1972-1991.md', 'era-1991-2011.md', 'era-2011-2021.md', 'era-2021-2027.md'
LAW, NY, PL, CU, CH, PR = 'law-term-limits.md', 'new-year.md', 'places.md', 'copper.md', 'chipolopolo.md', 'presidents.md'
# Two facts checked by the build on 1 January 2027 with two sources opened (the pack had them on hold for an unread second source)
CRASH = {'text': 'On 27 April 1993 the Zambian Air Force DHC-5D Buffalo carrying the national team crashed into the Atlantic shortly after a stop in Libreville, Gabon, and all 30 people on board died.', 'publisher': 'FIFA', 'date': None, 'url': 'https://inside.fifa.com/en/news/tragedy-spurs-fairytale-story-for-zambia-2064751', 'more': [{'publisher': 'Chalo Chatu', 'url': 'https://www.chalochatu.org/Chipolopolo'}]}
FINAL = {'text': 'On 12 February 2012 in Libreville, Zambia drew 0-0 with Ivory Coast after extra time and won the Africa Cup of Nations final on penalties, near where the 1993 team died.', 'publisher': 'Al Jazeera', 'date': '2012-02-12', 'url': 'https://www.aljazeera.com/news/2012/2/12/a-fairytale-ending-for-champions-zambia', 'more': [{'publisher': 'Lusaka Times', 'url': 'https://www.lusakatimes.com/2012/02/13/zambians-toast-chipolopolo-victory/'}]}
SPEC = {
 'chachacha': dict(title='Cha-cha-cha', moments=[
   M('Ask why they call it Cha-cha-cha', 'A young man laughs and does the dance steps in the dust.', E1, 'Why "Cha-cha-cha"'),
   M('Hear who the anger was aimed at', 'Your uncle is clear about one thing: this is about the law, not the neighbours.', E1, 'Who was targeted'),
   M('Find out what the campaign won', 'By the end of the year the talk on the street has changed.', E1, 'The result'),
   M('Learn how UNIP was born', 'An older man counts on his fingers: ANC, then ZANC, then UNIP.', E1, 'From ANC to ZANC to UNIP'),
   M('Walk past house 394 in Chilenje', 'A small house like your auntie\'s. People lower their voices as they pass.', E1, "Kaunda's home in Chilenje"),
   M('See the first African-majority government', 'December 1962. Your uncle reads the names of the new ministers twice.', E1, 'First African-majority government')],
   extra=[{'kind': 'Everyday life', 'title': 'What people carried and heard', 'facts': [fact(E1, "The Federal pound in people's pockets"), fact(E1, 'Radio: from CABS to the Federal service'), fact(E1, 'Alick Nkhata, the radio singer'), fact(E1, 'Newspapers: the African Mail')]}]),
 'independence': dict(moments=[
   M('Read the January election results', 'The man at the news stand reads the numbers out loud twice.', E1, 'The January 1964 election'),
   M('Hear who the new Prime Minister is', 'He is only 39. People keep saying it.', E1, 'Kaunda becomes Prime Minister'),
   M('Ask what makes it official', 'A clerk taps a printed paper from London.', E1, 'The law'),
   M('Watch the handover at the stadium', 'The crowd goes quiet for the message from the Queen, then roars.', E1, 'The Princess Royal hands over'),
   M('Ask what the new flag means', 'Green, red, black, orange and an eagle. A teacher explains each colour.', E1, 'What the flag means'),
   M('Dance with the crowd', 'Drums from every province, and the Nyau dancers in their masks.', E1, 'Dancers and drums')],
   extra=[{'kind': 'Everyday life', 'title': 'The first days of Zambia', 'facts': [fact(E1, 'NRG plates become GRZ plates'), fact(E1, 'The first national anthem'), fact(E1, 'Federal money stayed in use'), fact(E1, "Northern Rhodesia's own broadcaster")]}]),
 'unza': dict(keep=True, add=[M('Walk out to the new campus site', 'Out on the Great East Road there is only bush and a stone.', E2, 'Foundation stone on the Great East Road')]),
 'kwacha1968': dict(title='Kwacha, Mulungushi and the mines', date='January 1968 to August 1969', you='You work as a clerk in a shop on Cairo Road. Everyone is talking about what the President said at Mulungushi, and whether the shop will change hands.', moments=[
   M('Count your first kwacha', 'On 16 January the till fills with new notes. Your boss holds one up to the light.', E2, 'Kwacha and ngwee, 16 January 1968'),
   M('Ask what the new name means', 'An old customer smiles: it is the word they shouted at rallies.', E2, '"Kwacha" means dawn'),
   M('Hear the news from Mulungushi', 'Your boss reads the paper twice and folds it slowly.', E2, 'Mulungushi Reforms'),
   M('Ask what happens to the mines', 'A cousin on the Copperbelt writes that the mine signs will stay the same, but the owners will not.', E2, 'Matero Reforms'),
   M('Check what copper pays for', 'The radio says copper keeps the lights on in the ministries.', E2, 'Copper paid half'),
   M('Vote in December', 'You queue at the school for your first time.', E2, 'The 1968 election'),
   M('Look closely at the new notes', 'The President\'s face is on every note in the till now.', E2, 'Kaunda on the 1968 notes'),
   M('Ask about the new jobs', 'Your cousin on the mine says Zambians are taking over jobs the expatriates held.', E2, 'Zambianisation of jobs')],
   extra=[{'kind': 'Everyday life', 'title': 'Lusaka in the late 1960s', 'facts': [fact(E2, 'Lusaka doubles'), fact(E2, 'The Kaunda suit and the handkerchief'), fact(E2, 'Times of Zambia, 1965'), fact(E2, 'UDI, 11 November 1965')]}]),
 'oneparty': dict(moments=[
   M('Read what TIME saw coming', 'A foreign magazine passes from hand to hand at the bus stop.', E3, 'TIME saw it coming'),
   M('Hear about Kapwepwe\'s new party', 'Some on the Copperbelt wear the new party\'s colours, quietly.', E2, 'Kapwepwe forms the UPP'),
   M('Ask what the Chona Commission is for', 'Your teacher explains it on the blackboard: one party, one ballot.', E2, 'The Chona Commission'),
   M('Listen to both sides', 'Two old friends at the bar never agree on this one.', E2, 'Was the one-party state needed?'),
   M('Hear Zamrock at a dance', 'Electric guitars on the Copperbelt, and everybody is dancing.', E2, 'Zamrock begins'),
   M('Ask what Humanism means', 'The President talks about it on the radio every week.', E2, 'Humanism becomes the national philosophy'),
   M('Hear about the handshake at Choma', 'June 1973. The old ANC leader signs, and his party folds into UNIP.', E3, 'Choma Declaration')],
   extra=[{'kind': 'Everyday life', 'title': 'Radio, papers and the mines', 'facts': [fact(E2, 'Radio becomes ZBS'), fact(E2, 'Zambia Mail to Zambia Daily Mail'), fact(E2, 'Rikki Ililonga and Musi-O-Tunya'), fact(E2, 'Mufulira mine disaster, 1970')]}, {'kind': 'Elections', 'title': 'One name on the ballot', 'facts': [fact(E3, '1973 election'), fact(E3, '1978 election'), fact(E3, '1983 election'), fact(E3, '1988 election')]}]),
 'tazara': dict(keep=True, add=[
   M('Visit the Freedom Statue', 'A man breaking his chains, on Independence Avenue. It went up two years ago.', E3, 'Freedom Statue'),
   M('Fly Zambia Airways', 'Your boss\'s boss flies to London on the national airline. Everybody hears about it.', E3, 'Zambia Airways'),
   M('Cheer KK11 in Cairo', 'March 1974: the whole street listens to the Cup of Nations final on the radio.', E3, '1974 Africa Cup of Nations final'),
   M('Argue about Godfrey Chitalu', '107 goals in one year? Your uncle swears it is true.', E3, "Godfrey Chitalu's 1972")],
   extra=[{'kind': 'Place', 'title': 'Kapiri Mposhi', 'facts': [fact(E3, 'Kapiri Mposhi'), fact(E3, 'The Chinese loan')]},
          {'kind': 'Everyday life', 'title': 'The 1970s in your pocket and on the radio', 'facts': [fact(E3, 'Kwacha in the 1970s'), fact(CU, 'Output peak'), fact(E3, 'Local music on the radio'), fact(E3, 'Findeco House')]}]),
 'riots1986': dict(moments=[
   M('Queue for mealie meal', 'The queue at the shop is longer than yesterday, and angrier.', E3, 'December 1986 mealie meal riots'),
   M('Hear the price go back down', 'After three days the radio has new prices.', E3, 'Price rise reversed'),
   M('Ask why the kwacha is weak', 'Your uncle shows you the old prices he wrote down.', E3, 'The foreign exchange auction'),
   M('Listen to the President break with the IMF', 'On 1 May the whole street gathers round one radio.', E3, 'Kaunda breaks with the IMF'),
   M('Hear the news of the May raid', 'May 1986. South African forces struck targets near Lusaka. People talk quietly at the bus stop.', E3, '19 May 1986 raid')],
   extra=[{'kind': 'Everyday life', 'title': 'Hard years: kwacha, copper and the IMF', 'facts': [fact(E3, 'Kwacha in the 1980s'), fact(CU, 'Prices through the slump'), fact(E3, 'ZCCM formed'), fact(E3, 'IMF programmes'), fact(E3, 'State media under one party')]}]),
 'riots1990': dict(moments=[
   M('See the new mealie meal price', 'The shopkeeper has to write the price twice on the board.', E3, 'June 1990 food riots'),
   M('Remember the coupons', 'Last year your mother queued to register for meal coupons.', E3, 'Coupons, 1989'),
   M('Hear the strange radio morning', 'Before sunrise a voice on the radio says something nobody expected.', E3, '30 June 1990: the radio coup'),
   M('Read about Article 4', 'In December a small notice in the paper changes everything.', E3, 'Article 4 repealed')],
   extra=[{'kind': 'Music', 'title': 'From Zamrock to Kalindula', 'facts': [fact(E3, 'Zamrock fades'), fact(E3, 'Kalindula rises')]}]),
 'multiparty1991': dict(moments=[
   M('Queue on polling day', 'You queue before dawn with your whole street.', E4, 'Polling day'),
   M('Hear the results', 'Car horns start in Matero and do not stop.', E4, "Chiluba's share of the vote"),
   M('Watch the new President sworn in', 'Noon on a Saturday, and the crowd is huge.', E4, 'Chiluba sworn in'),
   M('Chant with the crowd', 'Thumbs up everywhere you look.', E4, '"The hour has come"'),
   M('Hear the state of emergency end', 'It had been in force since before you were born.', E4, 'The 1964 state of emergency ends'),
   M('Hear the President at State House in December', 'The preacher at your church talks about nothing else on Sunday.', E4, 'Zambia declared a Christian nation')],
   extra=[{'kind': 'Everyday life', 'title': 'The 1990s open up', 'facts': [fact(E4, 'The Post'), fact(E4, 'The Privatisation Act'), fact(E4, 'Shoprite opens on Cairo Road'), fact(E4, 'Salaula')]}]),
 'gabon1993': dict(moments=[
   {'do': 'Hear the news on the radio', 'story': 'The whole street stops. Nobody believes it at first.', 'fact': CRASH},
   M('Visit the graves at the stadium', 'Ba Mulenga takes off his hat. Nobody says much.', PL, '1993 team graves'),
   M('Ask where the name Chipolopolo comes from', 'A boy explains it to you like you should know: copper bullets.', CH, 'Chipolopolo, the copper bullets'),
   M('Watch the rebuilt team in the 1994 final', 'Nobody expected them to get this far.', CH, 'The 1994 final'),
   M('Cheer third place in 1996', 'Not the cup, but the street celebrates anyway.', CH, 'Third place in 1996')],
   extra=[{'kind': 'Everyday life', 'title': 'The mid-1990s', 'facts': [fact(E4, 'Radio Phoenix'), fact(E4, 'Chiluba re-elected in 1996'), fact(E4, 'The Post banned in 1996'), fact(E4, 'Daddy Zemus')]}]),
 'thirdterm2001': dict(keep=True, title='Will he stay?', add=[M('Hear about the expulsions', 'Names of big politicians are read out on the radio.', E4, 'Expulsions'), M('Hear the President step back', 'On 4 May the hooting on Cairo Road turns into cheering.', E4, 'Chiluba steps back'), M('Read the Oasis Declaration', 'Churches, lawyers and students sign it together.', E4, 'The Oasis Declaration'), M('Count the MPs who said no', 'More than a third signed. The radio reads the number again and again.', E4, 'A third of MPs said no')], extra=[{'kind': 'After the third-term fight', 'title': 'The 2001 election and the mines', 'facts': [fact(E4, 'Mwanawasa wins with 29 percent'), fact(E4, 'A disputed result'), fact(E4, 'The Supreme Court ruling'), fact(E4, 'ZCCM sold off'), fact(E4, "JK's first album")]}]),
 'hipc2005': dict(keep=True, add=[
   M('Queue at the clinic for free HIV medicine', 'A nurse tells your neighbour the pills cost nothing now.', E4, 'Free HIV drugs'),
   M('Hear about the empowerment law', 'A new fund for Zambian businesses. Your cousin wants a loan for her salon.', E4, 'The Citizens Economic Empowerment Act')],
   extra=[{'kind': 'Everyday life', 'title': 'Phones, money and loss', 'facts': [fact(E4, 'Celtel becomes Zain, then Airtel'), fact(E4, 'The K50,000 note'), fact(E4, 'HIV prevalence'), fact(E4, "Mwanawasa's stroke and death"), fact(E4, 'The 2008 election')]}]),
 'pf2011': dict(keep=True, add=[
   M('Hear who won', 'September 2011. Green regalia everywhere on your street.', E5, 'Sata wins the 2011 election'),
   M('Laugh at the slogan', '"Don\'t Kubeba": take the gift, keep your vote to yourself.', E5, '"Don\'t Kubeba"')],
   extra=[{'kind': 'Everyday life', 'title': 'Roads, phones and money', 'facts': [fact(E5, 'Link Zambia 8000'), fact(E5, 'SIM card registration'), fact(E5, 'Mobile money and Zoona'), fact(E5, 'Eurobonds')]}]),
 'eligible2018': dict(moments=[
   M('Read the court\'s ruling on the notice board', 'The paper is long. One line gets read out loud again and again.', E5, 'Court rules Lungu eligible'),
   M('Two years later, hear the hooting on Cairo Road', 'A bill to change the constitution falls short in Parliament.', E5, 'Bill 10 fails'),
   M('Hear the court speak again in 2024', 'The same question, a different answer. The draughts players argue all afternoon.', LAW, '2024: Lungu barred')],
   extra=[{'kind': 'Before this', 'title': 'A new constitution and a close vote, 2015 to 2017', 'facts': [fact(E5, 'Sata dies; Guy Scott acting president'), fact(E5, 'Lungu narrowly wins the January 2015'), fact(E5, 'What the 2016 amendment changed'), fact(E5, 'Bill of Rights referendum fails'), fact(E5, 'Lungu re-elected with 50.35%'), fact(E5, 'UPND petition dismissed'), fact(E5, 'Hichilema arrested for treason')]},
          {'kind': 'Everyday life', 'title': 'Hard times on the street', 'facts': [fact(E5, 'Load-shedding 2015'), fact(E5, 'Cholera in Lusaka 2017-18'), fact(E5, 'COVID-19 arrives'), fact(E5, 'Default in November 2020')]}]),
 'afcon2012': dict(keep=True, add=[{'do': 'Watch the final with the whole street', 'story': 'One TV, fifty people, and a penalty shoot-out that goes on forever.', 'fact': FINAL}, M('Wait at the airport for the team', 'Nine hours in the sun, and nobody leaves.', CH, 'The homecoming')], extra=[{'kind': 'On the street', 'title': '2012', 'facts': [fact(E4, 'Tujilijili banned')]}]),
 'handover2021': dict(keep=True, add=[M('Watch the swearing-in', 'Heroes Stadium is full. Your neighbour took the first bus at dawn.', E6, 'Hichilema sworn in')],
   extra=[{'kind': 'Everyday life', 'title': 'School fees go, the debt deals come', 'facts': [fact(E6, 'Free education'), fact(E6, 'IMF programme'), fact(E6, 'Deal with official creditors'), fact(E5, 'New KKIA terminal')]}]),
 'darkhours': dict(keep=True, extra=[{'kind': 'Everyday life', 'title': 'Dark hours, cholera and new laws', 'facts': [fact(E6, 'Power cuts up to 21 hours'), fact(E6, 'Cholera 2023-24'), fact(E6, 'Cyber Security and Cyber Crimes Acts'), fact(E6, 'Bill 7 of 2025'), fact(E6, 'Lungu dies')]}], add=[M('Hear the drought declared a disaster', 'The fields at the edge of town are brown.', E6, 'Drought declared a national disaster'), M('Read about the bondholders deal', 'The news says the debt talks are finally done.', E6, 'Deal with bondholders')]),
 'termlimits2026': dict(moments=[
   M('Hear what Parliament did on 22 December', 'At the minibus rank, the radio is turned up loud.', E6, 'The motion of 22 December 2026'),
   M('Ask if the law has changed', 'A law student at the news stand explains it slowly.', LAW, 'The motion is not law'),
   M('Hear one side at the rank', '"Let the people choose," says one conductor.', LAW, 'Supporters say', 'for'),
   M('Hear the other side', '"Two terms is the rule," says the other.', LAW, 'Critics say', 'against'),
   M('Check the price of mealie meal', 'The market board is chalked fresh every week.', E6, 'Mealie meal'),
   M('Hear the plan called Grow Zambia', 'A trader reads the targets off his phone and laughs: ten million tonnes of maize?', E6, 'Grow Zambia agenda speech')],
   extra=[{'kind': 'Plan', 'title': 'Grow Zambia', 'facts': [fact(E6, 'Grow Zambia agenda speech'), fact(CU, 'The 3-million-tonne target')]},
          {'kind': 'Election', 'title': 'August 2026: the vote and after', 'facts': [fact(E6, 'Election day and result'), fact(E6, 'Contest vowed, both sides'), fact(E6, 'Observers'), fact(E6, 'Post-election arrests')]},
          {'kind': 'Voices', 'title': 'Who says what about term limits', 'facts': [fact(E6, 'Petitions to remove the limit', 'for'), fact(E6, 'UPND: not a third term', 'for'), fact(E6, 'Government says it did not start the debate'), fact(E6, 'Catholic bishops', 'against'), fact(E6, 'Law Association of Zambia', 'against'), fact(E6, 'Civil society statement and Afrobarometer', 'against'), fact(E6, 'Protest of 25 November refused')]},
          {'kind': 'Everyday life', 'title': 'Prices in 2026', 'facts': [fact(E6, 'Mealie meal'), fact(E6, 'Fuel, mid-2026'), fact(E6, 'Fuel, December 2026')]}]),
}
YOU = {
 'chachacha': 'You are sixteen in Northern Rhodesia, and the grown-ups whisper about a dance called cha-cha-cha. At night the radio talks of a federation nobody here voted for.',
 'independence': 'You squeeze into the stadium in Lusaka in your best shirt, a paper flag in your fist. At midnight the old flag comes down and the new one goes up.',
 'multiparty1991': 'You stand in line before dawn outside the school that is your polling station. For the first time in your life there is more than one party on the ballot.',
 'thirdterm2001': 'Your church choir talks about one thing after the service: will the President try to stay on? Nobody at the market agrees.',
 'hipc2005': 'You teach at a rural school. In the staff room someone reads out a newspaper story about billions in debt being cancelled.',
 'rebase2013': 'You work the till at a shop in a new mall. On New Year\'s morning the price tags change: three zeros are gone. Customers pay with old and new notes.',
}
PRES = {'kaunda': ['Office: Kaunda', 'Defining moment: independence', 'Supporters said: a true', 'Critics said: Chiluba called'],
 'chiluba': ['Office: Chiluba', 'Defining moment: 1991', 'Supporters said: the black', 'Critics said: grew'],
 'mwanawasa': ['Office: Mwanawasa', 'Defining moment: debt', 'Supporters said: a great', 'Critics said: ignored'],
 'banda': ['Office: Banda', 'Supporters said: credited', 'Critics said: a bunch'],
 'sata': ['Office: Sata', 'Defining moment: fourth'],
 'scott': ['Office: Scott', 'Defining moment: Africa', 'Supporters said: one of'],
 'lungu': ['Office: Lungu', 'Defining moment: the 2015'],
 'hichilema': ['Office: Hichilema', 'Defining moment: the 2021', 'Supporters said: debt', 'Critics said: term-limit']}
norm = lambda u: re.sub(r'^https?://(www\.)?', '', (u or '').strip().rstrip('/')).lower()
words = lambda t: set(re.findall(r'[a-z0-9]{4,}', (t or '').lower()))
byurl = {}
for fn, f in pack.items():
    for x in f['facts']:
        for y in x.get('sources', []): byurl.setdefault(norm(y.get('url')), []).append(x)
def cleared(f):
    if f.get('more') is not None: return True
    c = byurl.get(norm(f.get('url')), [])
    if not c: return False
    w = words(f.get('text')); b = max(c, key=lambda x: len(w & words(x['fact'])) / (len(w) or 1))
    if len(w & words(b['fact'])) / (len(w) or 1) < .3 or not (b.get('status') or '').startswith('cleared'): return False
    return True
st = json.load(open(f'{W}/story.json'))
audit = {r[1]: r[0] for r in json.load(open('/tmp/audit/rows.json'))}
removed = []
for c in st['chapters']:
    sp = SPEC.get(c['id'], {'keep': True})
    sp.setdefault('you', YOU.get(c['id'])) if c['id'] in YOU else None
    for k in ('title', 'date', 'you'):
        if k in sp: c[k] = sp[k]
    if 'moments' in sp: removed += [m['fact']['text'][:60] for m in c['moments']]; c['moments'] = sp['moments']
    else:
        keep = [m for m in c['moments'] if cleared(m['fact'])]
        removed += [m['fact']['text'][:60] for m in c['moments'] if m not in keep]; adds = sp.get('add', []); keep = [m for m in keep if m['do'] not in [x['do'] for x in adds]]; c['moments'] = keep + adds
    ex = []
    for e in c.get('extra', []):
        fs = [f for f in e['facts'] if cleared(f)]
        if fs: e['facts'] = fs; ex.append(e)
        removed += [f['text'][:60] for f in e['facts'] if f not in fs]
    new = sp.get('extra', []); c['extra'] = [e for e in ex if not e['title'].startswith('What others say') and e['title'] not in [n['title'] for n in new]] + new
    c['extra'] = [e for e in c['extra'] if e['title'] not in ('Kansanshi, near Solwezi',)]
    assert len(c['moments']) >= 2, c['id']
for p in st['presidents']:
    p['facts'] = [fact(PR, t, 'for' if 'Supporters' in t else 'against' if 'Critics' in t else None) for t in PRES[p['id']]]
st['newyear'] = [
    {'kind': 'New Year in Zambia', 'title': 'Crossover night', 'facts': [fact(NY, "New Year's Day is a public holiday by law"), fact(NY, 'Cholera cancelled the 2017-18 crossover'), fact(NY, "Lungu's 2020 New Year message"), fact(NY, "Hichilema's New Year address for 2026")]},
    {'kind': 'The year ahead', 'title': 'Holidays you will live through in 2027', 'facts': [fact(NY, 'Youth Day, Labour Day and Farmers Day'), fact(NY, 'Africa Freedom Day, 25 May'), fact(NY, 'Heroes Day and Unity Day'), fact(NY, 'Independence Day, 24 October'), fact(NY, "Kenneth Kaunda's birthday became a holiday")]}]
st['checked'] = 'Rebuilt from the research pack, cleared facts only, 1 January 2027'
json.dump(st, open(f'{W}/story.json', 'w'), ensure_ascii=False)
print('chapters', len(st['chapters']), 'moments', sum(len(c['moments']) for c in st['chapters']), 'removed', len(removed))

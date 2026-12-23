"""Independent flat-square checker for the benchmark openings and adjudication."""
from collections import Counter

START = "rnbakabnr......... .c.....c.p.p.p.p.p......... .........P.P.P.P.P.C.....C..........RNBAKABNR".replace(" ","")
BOOK = [[], "h2e2 h9g7 h0g2 b9c7 i0h0 i9h9 c3c4 g6g5".split(),
        "c3c4 b7c7 h2e2 c9e7 h0g2 h9g7 i0h0 i9h9".split()]


def index(s):
    return ord(s[0])-97 + (9-int(s[1]))*9


def reaches(board, i, j):
    if i==j:
        return False
    y,x=divmod(i,9)
    v,u=divmod(j,9)
    dx,dy=u-x,v-y
    a,b=abs(dx),abs(dy)
    p=board[i].upper()
    red=board[i].isupper()
    if board[j]!='.' and board[j].isupper()==red:
        return False
    if p in 'RC' or (p=='K' and board[j].upper()=='K' and a==0):
        if a and b:
            return False
        lo,hi=sorted([i,j])
        blocks=sum(t!='.' for t in board[lo+1 if a else lo+9:hi:1 if a else 9])
        return blocks==int(p=='C' and board[j]!='.')
    if p in 'AK':
        return 3<=u<=5 and (v>=7 if red else v<=2) and (a+b==1 if p=='K' else a==b==1)
    if p=='B':
        return a==b==2 and (v>=5 if red else v<=4) and board[(i+j)//2]=='.'
    if p=='N':
        return a*b==2 and board[i+(dx//2 if a==2 else dy//2*9)]=='.'
    if p=='P':
        return (a==0 and dy==(-1 if red else 1)) or (b==0 and a==1 and (y<5 if red else y>4))
    return False


def checked(board,red):
    king=board.index('K' if red else 'k')
    return any(reaches(board,i,king) for i,p in enumerate(board) if p!='.' and p.isupper()!=red)


def moves(board,red):
    for i,p in enumerate(board):
        if p=='.' or p.isupper()!=red:
            continue
        for j,target in enumerate(board):
            if target.upper()=='K' or not reaches(board,i,j):
                continue
            after=list(board)
            after[i],after[j]='.',p
            if not checked(after,red):
                yield (i,j),''.join(after)


def check(record):
    board=START
    red=True
    seen=Counter({(board,red):1})
    quiet=0
    prefix=BOOK[record['opening']]
    line=prefix+[m for r in record['history'] for m in (r['action'],r['reply']) if m]
    terminal=None
    for ply,m in enumerate(line):
        if terminal:
            raise ValueError('moves after terminal')
        i,j=index(m[:2]),index(m[2:])
        quiet=quiet+1 if board[j]=='.' else 0
        legal=dict(moves(board,red))
        if red and ply>=len(prefix) and record.get('requests'):
            call=record['requests'][(ply-len(prefix))//2][-1]
            if 'forcedAction' in call and (len(legal)!=1 or call['forcedAction']!=m):
                raise ValueError('claimed forced move has alternatives or wrong action')
        board=legal[i,j]
        red=not red
        seen[board,red]+=1
        if not next(moves(board,red),None):
            terminal=('黑胜' if red else '红胜','将死' if checked(board,red) else '困毙')
        elif seen[board,red]>=3:
            terminal=('和棋','三次重复局面')
        elif quiet>=120:
            terminal=('和棋','连续120个半回合无吃子')
    if terminal!=(record['score']['outcome'],record['score']['reason']):
        raise ValueError((terminal,record['score']))

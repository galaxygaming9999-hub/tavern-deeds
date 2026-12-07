package tavern

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
)

// shares_test.gno checks v5's rule: a lot tended in the last period holds
// TendedShares of the dividend pool, a wilted or never-tended lot WiltedShares.

func checkShares(t *testing.T) {
	t.Helper()
	var sum int64
	for _, p := range wd.plots {
		if p != nil {
			sum += p.Shares
		}
	}
	if sum != wd.shares {
		t.Fatalf("world counts %d shares but its lots hold %d", wd.shares, sum)
	}
}

func TestTendedLotsEarnDouble(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	mustBuy(t, l, bob, 1, 0, 5*gnot, 2*gnot, 10) // alice gets bob's 1 GNOT fee
	if err := tend(alice, 0, 0, 20); err != nil {
		t.Fatal(err.Error())
	}
	// Carol's 1 GNOT fee is split by shares: alice 2, bob 1.
	mustBuy(t, l, carol, 2, 0, 5*gnot, 2*gnot, 30)
	a, b := pendingFor(alice), pendingFor(bob)
	// Alice also has her own first fee (2 GNOT, held as dust until bob came);
	// beyond it, she earns twice what bob does, from the fee and the tax.
	if d := (a - 2*gnot) - 2*b; d < -1 || d > 1 || b < 333_333 {
		t.Fatalf("want alice to earn twice bob's share, got %d and %d", a-2*gnot, b)
	}
	checkShares(t)
	checkSolvent(t, l)

	// A period later alice's lot has wilted: the next fee is split equally,
	// three ways now that carol holds a lot.
	h := 20 + PeriodBlocks + 1
	settleAll(h)
	before := pendingFor(alice)
	beforeCarol := pendingFor(carol)
	mustBuy(t, l, alice, 3, 0, 5*gnot, 2*gnot, h)
	if got := pendingFor(alice) - before; got != pendingFor(carol)-beforeCarol {
		t.Fatalf("a wilted lot should earn like a never-tended one: alice +%d, carol +%d", got, pendingFor(carol)-beforeCarol)
	}
	checkShares(t)
	checkSolvent(t, l)
}

func TestTendingMoreEarnsNothingExtra(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	mustBuy(t, l, bob, 1, 0, 5*gnot, 2*gnot, 10)
	tend(alice, 0, 0, 11)
	for i := 0; i < 50; i++ {
		tend(bob, 1, 0, int64(12+i))
	}
	before := pendingFor(alice)
	beforeBob := pendingFor(bob)
	mustBuy(t, l, carol, 2, 0, 5*gnot, 2*gnot, 100)
	if pendingFor(alice)-before != pendingFor(bob)-beforeBob {
		t.Fatalf("one tend and fifty tends should earn the same share")
	}
	checkSolvent(t, l)
}

func TestNewHolderStartsWilted(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	tend(alice, 0, 0, 11)
	// Bob buys alice's tended lot: the shares belong to the care, not the land.
	mustBuy(t, l, bob, 0, 0, 6*gnot, 7*gnot, 12)
	if p := wd.plots[0]; p.Shares != WiltedShares || p.Tends != 0 {
		t.Fatalf("a new holder should start with %d share and no tends, got %d and %d", WiltedShares, p.Shares, p.Tends)
	}
	checkShares(t)
	checkSolvent(t, l)
}

// TestSolvencyWithTends is the churn test with tending mixed in and gaps long
// enough for lots to wilt, checking the shares and the books after every step.
func TestSolvencyWithTends(t *testing.T) {
	resetState()
	l := &ledger{}
	people := []address{alice, bob, carol}
	h := int64(0)
	for step := 0; step < 300; step++ {
		who := people[step%3]
		x := (step * 7) % Size
		y := (step * 5) % Size
		h += int64(step*977)%(PeriodBlocks/2) + 1
		price := MinPrice + int64((step*13)%20)*gnot
		i := y*Size + x

		switch step % 7 {
		case 0, 1, 2:
			cost := MinPrice
			settleAll(h)
			if p := wd.plots[i]; p != nil {
				if p.Owner == who {
					continue
				}
				cost = p.Price
			}
			mustBuy(t, l, who, x, y, price, cost+MinDeposit(price)+int64(step%4)*gnot, h)
		case 3, 4:
			// tend every lot this player holds
			for k, p := range wd.plots {
				if p != nil && p.Owner == who {
					tend(who, k%Size, k/Size, h)
				}
			}
		case 5:
			if out, err := claim(who, h); err == nil {
				l.pays(out)
			}
		case 6:
			if out, err := abandon(who, x, y, h); err == nil {
				l.pays(out)
			}
		}
		checkShares(t)
		checkSolvent(t, l)
	}
	if l.out > l.in {
		t.Fatalf("paid out more than came in")
	}
}

func TestImportKeepsTendedShares(t *testing.T) {
	resetState()
	sealed = false
	defer func() { sealed = true }()
	// lastTend 90 is within a period of block 100; lastTend 0 means never tended.
	a, b := testutils.TestAddress("share-a"), testutils.TestAddress("share-b")
	data := "0,0," + a.String() + ",5000000,300000,1000000,0,50,0,4,90,0,;" +
		"1,0," + b.String() + ",5000000,300000,1000000,0,50,0,0,0,0,"
	if _, err := importLots(Admin, data, 600_000, 100); err != nil {
		t.Fatal(err.Error())
	}
	if wd.plots[0].Shares != TendedShares || wd.plots[1].Shares != WiltedShares {
		t.Fatalf("imported shares: want %d and %d, got %d and %d", TendedShares, WiltedShares, wd.plots[0].Shares, wd.plots[1].Shares)
	}
	checkShares(t)
}

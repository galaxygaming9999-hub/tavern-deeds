package tavern

import (
	"testing"

	"gno.land/p/nt/testutils/v0"
)

// shares_test.gno checks the sliding share: every lot holds BaseShares of the
// dividend pool plus one for each tend in the last period, up to
// FullCareTends, so full care earns twice what an untended lot does.

func checkShares(t *testing.T) {
	t.Helper()
	var sum int64
	for _, p := range wd.plots {
		if p != nil {
			sum += p.Shares
			if p.Shares < BaseShares || p.Shares > MaxShares {
				t.Fatalf("a lot holds %d shares, outside %d..%d", p.Shares, BaseShares, MaxShares)
			}
		}
	}
	if sum != wd.shares {
		t.Fatalf("world counts %d shares but its lots hold %d", wd.shares, sum)
	}
}

func tendTimes(t *testing.T, who address, x, y, n int, h int64) {
	t.Helper()
	for i := 0; i < n; i++ {
		if err := tend(who, x, y, h); err != nil {
			t.Fatal(err.Error())
		}
	}
}

// careTends tends n times, CareGapBlocks apart from height h, so every tend
// counts toward care. It returns the height of the last tend.
func careTends(t *testing.T, who address, x, y, n int, h int64) int64 {
	t.Helper()
	for i := 0; i < n; i++ {
		if err := tend(who, x, y, h+int64(i)*CareGapBlocks); err != nil {
			t.Fatal(err.Error())
		}
	}
	return h + int64(n-1)*CareGapBlocks
}

// earnings has alice and bob hold one lot each, alice tend hers aliceTends
// times and bob his bobTends times (spaced so each counts), then carol's
// claim pays a fee to both. It returns what each earned from that fee.
func earnings(t *testing.T, aliceTends, bobTends int) (int64, int64) {
	t.Helper()
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	mustBuy(t, l, bob, 1, 0, 5*gnot, 2*gnot, 10) // alice gets bob's 1 GNOT fee
	h := int64(20)
	if aliceTends > 0 {
		h = careTends(t, alice, 0, 0, aliceTends, 20)
	}
	if bobTends > 0 {
		if hb := careTends(t, bob, 1, 0, bobTends, 20); hb > h {
			h = hb
		}
	}
	settleAll(h)
	a0, b0 := pendingFor(alice), pendingFor(bob)
	mustBuy(t, l, carol, 2, 0, 5*gnot, 2*gnot, h)
	checkShares(t)
	checkSolvent(t, l)
	return pendingFor(alice) - a0, pendingFor(bob) - b0
}

// near allows for the remainder below one ugnot per care share that each
// payout carries forward as dust (at most a few hundred ugnot here).
func near(a, b int64) bool {
	d := a - b
	return d >= -300 && d <= 300
}

func TestFullCareEarnsDouble(t *testing.T) {
	a, b := earnings(t, int(FullCareTends), 0)
	if !near(a, 2*b) || b < 333_000 {
		t.Fatalf("full care should earn twice an untended lot, got %d and %d", a, b)
	}
}

func TestShareSlidesWithTends(t *testing.T) {
	a, b := earnings(t, 50, 0)
	if !near(2*a, 3*b) {
		t.Fatalf("50 tends should earn 1.5 times an untended lot, got %d and %d", a, b)
	}
	if s := wd.plots[0].Shares; s != BaseShares+50 {
		t.Fatalf("50 tends: want %d shares, got %d", BaseShares+50, s)
	}
}

func TestCareBeyondFullEarnsNothingExtra(t *testing.T) {
	a, b := earnings(t, int(FullCareTends), 250)
	if !near(a, b) {
		t.Fatalf("100 tends and 250 tends should earn the same, got %d and %d", a, b)
	}
}

func TestCareFadesOverADay(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	careTends(t, alice, 0, 0, 100, 100)
	p := wd.plots[0]
	cases := []struct {
		h    int64
		want int64
	}{
		{100, 200},
		{PeriodBlocks - 1, 200},
		{PeriodBlocks, 200},                  // a new period: all 100 still within the last period
		{PeriodBlocks + PeriodBlocks/2, 150}, // half of it has slipped out
		{2*PeriodBlocks - 1, 100},
		{2 * PeriodBlocks, 100},
		{5 * PeriodBlocks, 100},
	}
	for _, c := range cases {
		if got := sharesAt(p, c.h); got != c.want {
			t.Fatalf("at block %d: want %d shares, got %d", c.h, c.want, got)
		}
	}
	// tending in the next period counts on top of what is left of the last
	h := PeriodBlocks + PeriodBlocks/2
	careTends(t, alice, 0, 0, 30, h)
	if got := sharesAt(p, h); got != 180 {
		t.Fatalf("50 left plus 30 new: want 180 shares, got %d", got)
	}
}

func TestNewHolderStartsUntended(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	tendTimes(t, alice, 0, 0, 80, 11)
	// Bob buys alice's tended lot: the care belongs to the holder, not the land.
	mustBuy(t, l, bob, 0, 0, 6*gnot, 7*gnot, 12)
	if p := wd.plots[0]; p.Shares != BaseShares || p.Tends != 0 || recentTends(p, 12) != 0 {
		t.Fatalf("a new holder should start with %d shares and no tends, got %d and %d", BaseShares, p.Shares, p.Tends)
	}
	checkShares(t)
	checkSolvent(t, l)
}

// TestSolvencyWithTends is the churn test with varied tending and gaps long
// enough for care to fade, checking the shares and the books after every step.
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
			// tend every lot this player holds a varying number of times, in a
			// burst and spaced out; a tend's settle may foreclose a lot
			var mine []int
			for k, p := range wd.plots {
				if p != nil && p.Owner == who {
					mine = append(mine, k)
				}
			}
			for _, k := range mine {
				for n := 0; n < step%61; n++ {
					hh := h
					if n%2 == 1 {
						hh = h + int64(n)*CareGapBlocks
					}
					if err := tend(who, k%Size, k/Size, hh); err != nil && err.Error() != "this plot has no owner" {
						t.Fatal(err.Error())
					}
				}
			}
			h += int64(step%61) * CareGapBlocks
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

func TestImportCarriesCare(t *testing.T) {
	resetState()
	sealed = false
	defer func() { sealed = true }()
	// a carries 40 tends this period; b comes from a realm without care counts.
	a, b := testutils.TestAddress("share-a"), testutils.TestAddress("share-b")
	data := "0,0," + a.String() + ",5000000,300000,1000000,0,50,0,40,90,0,,0,40,0;" +
		"1,0," + b.String() + ",5000000,300000,1000000,0,50,0,7,90,0,"
	if _, err := importLots(Admin, data, 600_000, 100); err != nil {
		t.Fatal(err.Error())
	}
	if wd.plots[0].Shares != BaseShares+40 || wd.plots[1].Shares != BaseShares {
		t.Fatalf("imported shares: want %d and %d, got %d and %d", BaseShares+40, BaseShares, wd.plots[0].Shares, wd.plots[1].Shares)
	}
	checkShares(t)
}

// TestBurstCountsOnce: taps faster than CareGapBlocks grow the crop and the
// tend count, but only one of them counts toward care.
func TestBurstCountsOnce(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 10)
	tendTimes(t, alice, 0, 0, 100, 50)               // 100 taps in one block
	tendTimes(t, alice, 0, 0, 1, 50+CareGapBlocks-1) // still too soon
	p := wd.plots[0]
	if p.Tends != 101 || recentTends(p, 60) != 1 {
		t.Fatalf("a burst: want 101 tends and 1 care tend, got %d and %d", p.Tends, recentTends(p, 60))
	}
	tendTimes(t, alice, 0, 0, 1, 50+CareGapBlocks) // a gap later: counts
	if recentTends(p, 80) != 2 {
		t.Fatalf("after the gap: want 2 care tends, got %d", recentTends(p, 80))
	}
	checkShares(t)
	checkSolvent(t, l)
}

// TestTendSettlesFirst: tax that built up over a quiet stretch is paid out at
// the shares lots held during it, so tending just before a payout cannot take
// a bigger cut of it. Alice and bob hold equal lots untended for half a day;
// then alice tends (spaced, to full care) and claims. The quiet stretch's tax
// must split evenly between them.
func TestTendSettlesFirst(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 50*gnot, 20*gnot, 10)
	mustBuy(t, l, bob, 1, 0, 50*gnot, 20*gnot, 10)
	quiet := int64(10 + PeriodBlocks/2)
	settleAll(10)
	a0, b0 := pendingFor(alice), pendingFor(bob)
	// the first tend after the quiet stretch settles it at the old, equal shares
	if err := tend(alice, 0, 0, quiet); err != nil {
		t.Fatal(err.Error())
	}
	a1, b1 := pendingFor(alice)-a0, pendingFor(bob)-b0
	if a1 < 100_000 || !near(a1, b1) {
		t.Fatalf("the quiet stretch should split evenly, got alice %d and bob %d", a1, b1)
	}
	checkShares(t)
	checkSolvent(t, l)
}

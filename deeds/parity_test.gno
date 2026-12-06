package tavern

import (
	"testing"

	"gno.land/p/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/harberger/v1"
)

// The harberger package is this realm's money rules, extracted for other
// realms to reuse. This test runs the same 400 actions through the realm's
// engine and through a harberger.Market and checks they agree, lot by lot
// and coin by coin, after every step.
func TestHarbergerPackageParity(t *testing.T) {
	resetState()
	m := harberger.New(harberger.DefaultConfig(), NumPlots)
	people := []address{alice, bob, carol}
	h := int64(0)
	sameOut := func(step int, a []transfer, b []harberger.Transfer) {
		if len(a) != len(b) {
			t.Fatalf("step %d: %d payouts vs %d", step, len(a), len(b))
		}
		for i := range a {
			if a[i].to != b[i].To || a[i].amount != b[i].Amount {
				t.Fatalf("step %d: payout %v vs %v", step, a[i], b[i])
			}
		}
	}
	done := map[int]int{} // successful actions, by kind
	sameErr := func(step int, a, b error) bool {
		if (a == nil) != (b == nil) {
			t.Fatalf("step %d: realm error %v, package error %v", step, a, b)
		}
		if a == nil {
			done[step%7]++
		}
		return a == nil
	}
	for step := 0; step < 400; step++ {
		who := people[(step*5)%3]
		x, y := (step*7)%Size, (step*11)%Size
		i := y*Size + x
		h += int64((step*53)%4000) + 1
		price := MinPrice + int64((step*13)%25)*gnot

		switch step % 7 {
		case 0, 1, 2:
			settleAll(h)
			m.Settle(h)
			sent := m.Cost(i) + m.MinDeposit(price) + int64(step%5)*gnot/2
			a, errA := buy(who, x, y, price, sent, sent, h)
			b, errB := m.Buy(who, i, price, sent, sent, h)
			if sameErr(step, errA, errB) {
				sameOut(step, a, b)
			}
		case 3:
			a, errA := claim(who, h)
			b, errB := m.Claim(who, h)
			if sameErr(step, errA, errB) {
				sameOut(step, a, b)
			}
		case 4:
			a, errA := abandon(who, x, y, h)
			b, errB := m.Abandon(who, i, h)
			if sameErr(step, errA, errB) {
				sameOut(step, a, b)
			}
		case 5:
			a, errA := withdraw(who, x, y, gnot/4, h)
			b, errB := m.Withdraw(who, i, gnot/4, h)
			if sameErr(step, errA, errB) {
				sameOut(step, a, b)
			}
		case 6:
			sameErr(step, setPrice(who, x, y, price, h), m.SetPrice(who, i, price, h))
			sameErr(step, topUp(who, x, y, gnot/3, h), m.TopUp(who, i, gnot/3, h))
		}

		if wd.accPerPlot != m.DividendPerLot() || wd.owned != m.Held() || wd.totalTax != m.Stats().TotalTax {
			t.Fatalf("step %d: totals differ", step)
		}
		for j := 0; j < NumPlots; j++ {
			p, q := wd.plots[j], m.Lot(j)
			if (p == nil) != (q == nil) {
				t.Fatalf("step %d: lot %d held in one but not the other", step, j)
			}
			if p != nil && (p.Owner != q.Owner || p.Price != q.Price || p.Deposit != q.Deposit ||
				p.LastHeight != q.LastHeight || p.DivSnapshot != q.DivSnapshot || p.PaidFor != q.PaidFor ||
				p.TaxPaid != q.TaxPaid || p.Sales != q.Sales) {
				t.Fatalf("step %d: lot %d differs", step, j)
			}
		}
		for _, a := range people {
			if pendingFor(a) != m.Pending(a) || getFrom(wd.earned, a) != m.Earned(a) {
				t.Fatalf("step %d: %s pending %d/%d earned %d/%d", step, a, pendingFor(a), m.Pending(a),
					getFrom(wd.earned, a), m.Earned(a))
			}
		}
	}
	// make sure every kind of action really ran, not just failed the same way
	buys := done[0] + done[1] + done[2]
	if buys < 60 || done[3] < 20 || done[4] < 20 || done[5] < 20 || done[6] < 40 {
		t.Fatalf("too few actions succeeded to compare: %v", done)
	}
	t.Logf("successful actions by kind: %v", done)
	if owes() != m.Owes() {
		t.Fatalf("realm owes %d, package owes %d", owes(), m.Owes())
	}
}

package tavern

import (
	"strconv"
	"strings"
	"testing"
)

var (
	alice = address("g1alice0000000000000000000000000000000000")
	bob   = address("g1bob00000000000000000000000000000000000")
	carol = address("g1carol0000000000000000000000000000000000")
)

const gnot int64 = 1_000_000

// ledger tracks coins entering and leaving the realm, to check that the
// realm always holds exactly what it owes.
type ledger struct {
	in, out int64
}

func (l *ledger) pays(out []transfer) {
	for _, t := range out {
		l.out += t.amount
	}
}

// owes is everything the realm is liable for: deposits, credited balances,
// uncredited dividends and dust.
func owes() int64 {
	var total int64
	for _, p := range wd.plots {
		if p != nil {
			total += p.Deposit + (wd.accPerPlot - p.DivSnapshot)
		}
	}
	balances.Iterate("", "", func(k string, v any) bool {
		total += v.(int64)
		return false
	})
	return total + wd.dust
}

func checkSolvent(t *testing.T, l *ledger) {
	t.Helper()
	if l.in-l.out != owes() {
		t.Fatalf("realm holds %d but owes %d", l.in-l.out, owes())
	}
}

func mustBuy(t *testing.T, l *ledger, who address, x, y int, price, sent, h int64) []transfer {
	t.Helper()
	out, err := buy(who, x, y, price, sent, sent, h)
	if err != nil {
		t.Fatalf("buy (%d,%d) failed: %s", x, y, err.Error())
	}
	l.in += sent
	l.pays(out)
	return out
}

func expectErr(t *testing.T, err error, contains string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected an error containing %q, got none", contains)
	}
	if !strings.Contains(err.Error(), contains) {
		t.Fatalf("expected error containing %q, got %q", contains, err.Error())
	}
}

func TestClaimEmptyPlot(t *testing.T) {
	resetState()
	l := &ledger{}
	price := 5 * gnot
	sent := MinPrice + MinDeposit(price) // 1 GNOT fee + 0.1 GNOT deposit
	out := mustBuy(t, l, alice, 3, 4, price, sent, 100)

	if len(out) != 0 {
		t.Fatalf("claiming an empty plot should pay no one, got %d transfers", len(out))
	}
	p := wd.plots[4*Size+3]
	if p == nil || p.Owner != alice || p.Price != price || p.Deposit != MinDeposit(price) {
		t.Fatalf("unexpected plot state after claim")
	}
	if wd.owned != 1 {
		t.Fatalf("owned = %d, want 1", wd.owned)
	}
	// No one held a plot, so the fee waits as dust for the next distribution.
	if wd.dust != MinPrice {
		t.Fatalf("dust = %d, want %d", wd.dust, MinPrice)
	}
	checkSolvent(t, l)
}

func TestClaimFeeGoesToHolders(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 100) // fee -> dust
	mustBuy(t, l, bob, 1, 0, 5*gnot, 2*gnot, 100)   // fee + dust -> alice's plot

	if got := pendingFor(alice); got != 2*MinPrice {
		t.Fatalf("alice pending = %d, want %d", got, 2*MinPrice)
	}
	if got := pendingFor(bob); got != 0 {
		t.Fatalf("bob pending = %d, want 0 (he does not earn his own fee)", got)
	}
	checkSolvent(t, l)
}

func TestBuyout(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 2, 2, 5*gnot, MinPrice+gnot, 100) // alice deposit: 1 GNOT

	// Half a period later bob buys at alice's 5 GNOT price.
	h := int64(100) + PeriodBlocks/2
	taxSoFar := PeriodTax(5*gnot) / 2 // 0.05 GNOT
	out := mustBuy(t, l, bob, 2, 2, 8*gnot, 5*gnot+gnot, h)

	if len(out) != 1 || out[0].to != alice {
		t.Fatalf("expected one payout to alice")
	}
	want := 5*gnot + gnot - taxSoFar
	if out[0].amount != want {
		t.Fatalf("alice payout = %d, want %d", out[0].amount, want)
	}
	p := wd.plots[2*Size+2]
	if p.Owner != bob || p.Price != 8*gnot || p.Deposit != gnot || p.Sales != 1 {
		t.Fatalf("unexpected plot state after buyout")
	}
	// Alice paid 1 GNOT and sold for 5: 4 GNOT profit, plus dividends.
	if getFrom(wd.earned, alice) < 4*gnot {
		t.Fatalf("alice earnings = %d, want at least %d", getFrom(wd.earned, alice), 4*gnot)
	}
	checkSolvent(t, l)
}

func TestTaxIsSharedByHolders(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 10*gnot, MinPrice+5*gnot, 0)
	mustBuy(t, l, bob, 1, 0, 10*gnot, MinPrice+5*gnot, 0)
	before := pendingFor(alice) + pendingFor(bob)

	settleAll(PeriodBlocks) // one full period
	tax := 2 * PeriodTax(10*gnot)
	if wd.totalTax != tax {
		t.Fatalf("totalTax = %d, want %d", wd.totalTax, tax)
	}
	after := pendingFor(alice) + pendingFor(bob)
	if after-before != tax {
		t.Fatalf("holders gained %d, want %d", after-before, tax)
	}
	// Alice also got her own (carried) claim fee and bob's; otherwise they
	// share the tax equally.
	if pendingFor(alice) != pendingFor(bob)+2*MinPrice {
		t.Fatalf("alice %d, bob %d: tax should be split equally", pendingFor(alice), pendingFor(bob))
	}
	checkSolvent(t, l)
}

func TestForeclosure(t *testing.T) {
	resetState()
	l := &ledger{}
	price := 5 * gnot
	mustBuy(t, l, alice, 5, 5, price, MinPrice+MinDeposit(price), 0) // one period of tax
	mustBuy(t, l, bob, 6, 5, price, MinPrice+10*MinDeposit(price), 0)

	settleAll(2 * PeriodBlocks)
	if wd.plots[5*Size+5] != nil {
		t.Fatalf("alice's plot should be foreclosed")
	}
	if wd.plots[5*Size+6] == nil {
		t.Fatalf("bob's plot should still be held")
	}
	if wd.owned != 1 {
		t.Fatalf("owned = %d, want 1", wd.owned)
	}
	checkSolvent(t, l)
}

func TestClaimDividends(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 0)
	mustBuy(t, l, bob, 1, 1, 5*gnot, 2*gnot, 0)

	out, err := claim(alice, 10)
	if err != nil {
		t.Fatalf("claim failed: %s", err.Error())
	}
	l.pays(out)
	if len(out) != 1 || out[0].to != alice || out[0].amount < 2*MinPrice {
		t.Fatalf("unexpected claim payout")
	}
	if pendingFor(alice) != 0 {
		t.Fatalf("alice should have nothing pending after claiming")
	}
	_, err = claim(carol, 10)
	expectErr(t, err, "nothing to claim")
	checkSolvent(t, l)
}

func TestOwnerActions(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 7, 7, 5*gnot, MinPrice+2*gnot, 0)

	if err := setPrice(alice, 7, 7, 9*gnot, 10); err != nil {
		t.Fatalf("setPrice: %s", err.Error())
	}
	expectErr(t, setPrice(bob, 7, 7, 1*gnot, 10), "do not own")

	if err := topUp(alice, 7, 7, gnot, 10); err != nil {
		t.Fatalf("topUp: %s", err.Error())
	}
	l.in += gnot

	out, err := withdraw(alice, 7, 7, gnot/2, 10)
	if err != nil {
		t.Fatalf("withdraw: %s", err.Error())
	}
	l.pays(out)

	if err := decorate(alice, 7, 7, "🐉", "Dragon's <b>Den</b> [x](y)", 10); err != nil {
		t.Fatalf("decorate: %s", err.Error())
	}
	p := wd.plots[7*Size+7]
	if p.Emoji != "🐉" || p.Label != "Dragon's bDenb xy" {
		t.Fatalf("label not sanitized: %q", p.Label)
	}
	expectErr(t, decorate(alice, 7, 7, "<script>", "", 10), "emoji must be")

	out, err = abandon(alice, 7, 7, 20)
	if err != nil {
		t.Fatalf("abandon: %s", err.Error())
	}
	l.pays(out)
	if wd.plots[7*Size+7] != nil || wd.owned != 0 {
		t.Fatalf("plot should be empty after abandon")
	}
	checkSolvent(t, l)
}

func TestErrors(t *testing.T) {
	resetState()
	_, err := buy(alice, 12, 0, 5*gnot, 2*gnot, 2*gnot, 0)
	expectErr(t, err, "off the board")
	_, err = buy(alice, 0, 0, 1, 2*gnot, 2*gnot, 0)
	expectErr(t, err, "price must be")
	_, err = buy(alice, 0, 0, 5*gnot, MinPrice, MinPrice, 0)
	expectErr(t, err, "send at least")

	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 0)
	_, err = buy(alice, 0, 0, 6*gnot, 10*gnot, 10*gnot, 1)
	expectErr(t, err, "already own")
	_, err = buy(bob, 0, 0, 6*gnot, 5*gnot, 5*gnot, 1) // price 5 + deposit needed
	expectErr(t, err, "send at least")
	_, err = withdraw(alice, 0, 0, 999*gnot, 1)
	expectErr(t, err, "below your deposit")
	_, err = abandon(bob, 0, 0, 1)
	expectErr(t, err, "do not own")
	expectErr(t, topUp(alice, 0, 0, 0, 1), "send some")
}

// TestSolvencyUnderChurn runs a long mixed sequence and checks after every step
// that the realm can always pay everything it owes.
func TestSolvencyUnderChurn(t *testing.T) {
	resetState()
	l := &ledger{}
	people := []address{alice, bob, carol}
	h := int64(0)
	for step := 0; step < 300; step++ {
		who := people[step%3]
		x := (step * 7) % Size
		y := (step * 5) % Size
		h += int64((step*37)%3000) + 1
		price := MinPrice + int64((step*13)%20)*gnot
		i := y*Size + x

		switch step % 5 {
		case 0, 1, 2:
			cost := MinPrice
			settleAll(h)
			if p := wd.plots[i]; p != nil {
				if p.Owner == who {
					continue
				}
				cost = p.Price
			}
			sent := cost + MinDeposit(price) + int64(step%4)*gnot
			mustBuy(t, l, who, x, y, price, sent, h)
		case 3:
			if out, err := claim(who, h); err == nil {
				l.pays(out)
			}
		case 4:
			if out, err := abandon(who, x, y, h); err == nil {
				l.pays(out)
			}
		}
		checkSolvent(t, l)
	}
	if l.out > l.in {
		t.Fatalf("paid out more than came in")
	}
}

func TestRender(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 0)
	home := Render("")
	if !strings.Contains(home, "Tavern Deeds") || !strings.Contains(home, "🏠") {
		t.Fatalf("home page missing content")
	}
	if !strings.Contains(Render("plot/0/0"), "Buy this lot") {
		t.Fatalf("plot page missing buy link")
	}
	empty := Render("plot/1/1")
	if !strings.Contains(empty, "Claim this lot") {
		t.Fatalf("empty plot page missing claim link")
	}
	// Claim link pre-fills price 5 GNOT and sends fee + 3 days of tax (1.3 GNOT).
	if !strings.Contains(empty, "&x=1&y=1&newPrice=5000000&.send=1300000ugnot") {
		t.Fatalf("claim link not pre-filled: %s", empty)
	}
	// Buy link for alice's 5 GNOT plot: new price 7.5 GNOT, send 5 + 0.45.
	if !strings.Contains(Render("plot/0/0"), "&newPrice=7500000&.send=5450000ugnot") {
		t.Fatalf("buy link not pre-filled")
	}
	if !strings.Contains(Render("how"), "Harberger") {
		t.Fatalf("how page missing")
	}
}

func TestFormatting(t *testing.T) {
	cases := map[int64]string{
		1_000_000: "1 GNOT",
		1_500_000: "1.5 GNOT",
		20_000:    "0.02 GNOT",
		1:         "0.000001 GNOT",
	}
	for in, want := range cases {
		if got := fmtGnot(in); got != want {
			t.Fatalf("fmtGnot(%d) = %q, want %q", in, got, want)
		}
	}
	if taxPct() != "2%" {
		t.Fatalf("taxPct = %q", taxPct())
	}
}

func TestTend(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 2, 3, 5*gnot, 2*gnot, 100)

	expectErr(t, tend(bob, 2, 3, 101), "you do not own this plot")
	expectErr(t, tend(alice, 0, 0, 101), "this plot has no owner")
	expectErr(t, tend(alice, 12, 0, 101), "off the board")

	for i := 0; i < 5; i++ {
		if err := tend(alice, 2, 3, int64(110+i)); err != nil {
			t.Fatalf("tend failed: %s", err.Error())
		}
	}
	p := wd.plots[3*Size+2]
	if p.Tends != 5 || p.LastTend != 114 {
		t.Fatalf("tends=%d lastTend=%d, want 5 and 114", p.Tends, p.LastTend)
	}
	if wd.totalTends != 5 || countOf(tendsBy, alice) != 5 {
		t.Fatalf("tend counters wrong: total=%d alice=%d", wd.totalTends, countOf(tendsBy, alice))
	}
	// Tending moves no coins.
	checkSolvent(t, l)

	// A new owner starts with a fresh plot; the old owner's lifetime count stays.
	mustBuy(t, l, bob, 2, 3, 6*gnot, 6*gnot, 120)
	if wd.plots[3*Size+2].Tends != 0 {
		t.Fatalf("a bought plot should start untended")
	}
	if countOf(tendsBy, alice) != 5 {
		t.Fatalf("alice's lifetime tends should stay 5")
	}
	checkSolvent(t, l)
}

func TestStateAPI(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 1, 2, 5*gnot, 2*gnot, 100)
	decorate(alice, 1, 2, "🐉", `Say "hi"`, 100) // quotes are stripped by the label filter
	tend(alice, 1, 2, 101)

	s := Render("api/state")
	for _, want := range []string{
		`"owned":1`, `"totalTends":1`, `"x":1,"y":2`, `"owner":"g1alice0000000000000000000000000000000000"`,
		`"price":5000000`, `"emoji":"🐉"`, `"label":"Say hi"`, `"tends":1`, `"lastTend":101`,
		`"taxBps":200`, `"periodBlocks":23400`, `"activity":["`,
	} {
		if !strings.Contains(s, want) {
			t.Fatalf("state JSON missing %s:\n%s", want, s)
		}
	}
	if !strings.HasPrefix(s, "{") || !strings.HasSuffix(s, "}") {
		t.Fatalf("state is not a JSON object")
	}

	pl := Render("api/player/" + alice.String())
	for _, want := range []string{`"address":"g1alice`, `"pending":`, `"earned":`, `"tends":1`} {
		if !strings.Contains(pl, want) {
			t.Fatalf("player JSON missing %s: %s", want, pl)
		}
	}
	if jstr("a\"b\\c\n") != `"a\"b\\c\u000a"` {
		t.Fatalf("jstr escaping wrong: %s", jstr("a\"b\\c\n"))
	}
}

func TestVillageSVG(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, 2*gnot, 100)
	svg := villageSVG(-1)
	if !strings.HasPrefix(svg, "data:image/svg+xml;charset=utf-8,%3Csvg") || !strings.HasSuffix(svg, "%3C/svg%3E") {
		t.Fatalf("not an svg data URI")
	}
	// The URI must hold no raw character that ends a markdown link or image.
	if strings.ContainsAny(svg, " <>#()\"\n") {
		t.Fatalf("svg data URI has an unencoded character")
	}
	// alice's lot shows her flag colour; an untended lot grows no crop.
	soil := "%3Cuse%20href='%23s" + strconv.Itoa(HatIndex(alice)) + "'"
	if strings.Count(svg, soil) != 1 {
		t.Fatalf("alice's lot should be drawn once with her hat colour")
	}
	if strings.Contains(svg, "href='%23c") {
		t.Fatalf("an untended lot has no crop")
	}
	if !strings.Contains(svg, "href='%23p0'") {
		t.Fatalf("pool should be at level 0")
	}
	// The lot view outlines its lot.
	if !strings.Contains(villageSVG(5), "href='%23f'") {
		t.Fatalf("lot view should draw the focus outline")
	}
	if growthStage(0) != 0 || growthStage(2) != 1 || growthStage(9) != 2 || growthStage(29) != 3 || growthStage(30) != 4 {
		t.Fatalf("growth stages differ from the game")
	}
}

func TestFullBoardRender(t *testing.T) {
	resetState()
	l := &ledger{}
	for i := 0; i < NumPlots; i++ {
		mustBuy(t, l, address("g1"+strconv.Itoa(i%7)+"xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"), i%Size, i/Size, 5*gnot, 2*gnot, 100)
	}
	if !strings.Contains(Render(""), "data:image/svg+xml") {
		t.Fatalf("full board should render")
	}
}

// Settling every block must cost a lot exactly what settling once does: the
// fraction of a ugnot each settlement leaves over is carried, not dropped.
func TestTaxNotLostToFrequentSettling(t *testing.T) {
	const span = 3_000
	run := func(every int64) (int64, int64) {
		resetState()
		l := &ledger{}
		mustBuy(t, l, alice, 0, 0, MinPrice, MinPrice+5*gnot, 0) // 1 GNOT lot: 0.85 ugnot of tax a block
		mustBuy(t, l, bob, 1, 0, 7_300_001, MinPrice+5*gnot, 0)  // an awkward price
		for h := every; h <= span; h += every {
			settleAll(h)
		}
		settleAll(span)
		checkSolvent(t, l)
		return wd.plots[0].TaxPaid, wd.plots[1].TaxPaid
	}
	a1, b1 := run(span)
	a2, b2 := run(1)
	a3, b3 := run(7)
	if a1 != PeriodTax(MinPrice)*span/PeriodBlocks || b1 != PeriodTax(7_300_001)*span/PeriodBlocks {
		t.Fatalf("settled once: tax %d and %d", a1, b1)
	}
	if a2 != a1 || b2 != b1 || a3 != a1 || b3 != b1 {
		t.Fatalf("tax depends on how often lots are settled: once %d/%d, every block %d/%d, every 7 blocks %d/%d", a1, b1, a2, b2, a3, b3)
	}
}

// An owner who raises the price just before a buy lands cannot take the
// buyer's deposit: the buy fails at the buyer's limit, and nothing changes.
func TestBuyRespectsMaxCost(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 2, 2, 5*gnot, MinPrice+gnot, 100)
	if err := setPrice(alice, 2, 2, 6*gnot, 101); err != nil { // the front-run
		t.Fatal(err.Error())
	}
	_, err := buy(bob, 2, 2, 8*gnot, 5*gnot, 8*gnot, 101)
	expectErr(t, err, "above your limit")
	if p := wd.plots[2*Size+2]; p.Owner != alice || p.Price != 6*gnot {
		t.Fatalf("a refused buy changed the lot: %+v", p)
	}
	out, err := buy(bob, 2, 2, 8*gnot, 6*gnot, 8*gnot, 101)
	if err != nil {
		t.Fatal(err.Error())
	}
	l.in += 8 * gnot
	l.pays(out)
	if wd.plots[2*Size+2].Owner != bob {
		t.Fatalf("buy at the new price should go through")
	}
	checkSolvent(t, l)
}

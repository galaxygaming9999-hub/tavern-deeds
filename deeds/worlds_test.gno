package tavern

import (
	"strconv"
	"strings"
	"testing"
)

func player(i int) address {
	s := "g1p" + strconv.Itoa(i)
	for len(s) < 40 {
		s += "q"
	}
	return address(s)
}

// fillWorld seats n new players in the current world, one lot each.
func fillWorld(t *testing.T, l *ledger, from, n int) {
	for i := 0; i < n; i++ {
		k := from + i
		mustBuy(t, l, player(k), i%Size, i/Size, 5*gnot, 2*gnot, 10)
	}
}

func TestWorldCap(t *testing.T) {
	resetState()
	l := &ledger{}
	fillWorld(t, l, 0, MaxHolders)
	if wd.holders != MaxHolders || openWorld() != 1 {
		t.Fatalf("holders=%d open=%d, want %d and 1", wd.holders, openWorld(), MaxHolders)
	}
	// A holder can add lots in their own full world.
	mustBuy(t, l, player(0), 0, 11, 5*gnot, 2*gnot, 10)
	if wd.holders != MaxHolders {
		t.Fatalf("a second lot must not take a second seat")
	}
	// A newcomer is turned away with a pointer to world 2.
	_, err := buy(alice, 5, 11, 5*gnot, 2*gnot, 2*gnot, 10)
	expectErr(t, err, "newcomers play in world 2")

	// World 3 cannot open while world 2 has seats.
	if err := enter(2); err == nil {
		t.Fatalf("world 3 opened too early")
	}
	must(enter(1))
	mustBuy(t, l, alice, 3, 3, 5*gnot, 2*gnot, 10)
	if seatOf(alice) != 1 || homeWorld(alice) != 1 || len(worlds) != 2 {
		t.Fatalf("alice should hold a seat in world 2")
	}
	// One world at a time.
	view(0)
	_, err = buy(alice, 6, 11, 5*gnot, 2*gnot, 2*gnot, 10)
	expectErr(t, err, "your lots are in world 2")

	// Buying out a holder's only lot in a full world swaps the seat.
	mustBuy(t, l, bob, 1, 0, 8*gnot, 6*gnot, 10)
	if wd.holders != MaxHolders || seatOf(player(1)) != -1 || seatOf(bob) != 0 {
		t.Fatalf("buyout should move the seat: holders=%d", wd.holders)
	}
	// Abandoning your last lot frees your seat.
	out, err := abandon(bob, 1, 0, 10)
	must(err)
	l.pays(out)
	if wd.holders != MaxHolders-1 || seatOf(bob) != -1 || openWorld() != 0 {
		t.Fatalf("abandon should free the seat")
	}
}

func TestForeclosureFreesSeat(t *testing.T) {
	resetState()
	l := &ledger{}
	mustBuy(t, l, alice, 0, 0, 5*gnot, MinPrice+MinDeposit(5*gnot), 10)
	settleAll(10 + 3*PeriodBlocks)
	if wd.holders != 0 || seatOf(alice) != -1 {
		t.Fatalf("foreclosure should free alice's seat")
	}
}

func TestWorldRender(t *testing.T) {
	resetState()
	l := &ledger{}
	fillWorld(t, l, 0, MaxHolders)
	must(enter(1))
	mustBuy(t, l, alice, 2, 2, 5*gnot, 2*gnot, 10)
	if !strings.Contains(Render("w/2"), "## World 2") || !strings.Contains(Render(""), "## World 1") {
		t.Fatalf("world pages missing")
	}
	if !strings.Contains(Render("w/2/plot/2/2"), "&world=2&x=2&y=2") {
		t.Fatalf("lot page links should carry the world")
	}
	if !strings.Contains(Render("w/9"), "no such world") {
		t.Fatalf("missing world should say so")
	}
	if !strings.Contains(Render("api/worlds"), `"open":2`) {
		t.Fatalf("api/worlds: %s", Render("api/worlds"))
	}
	if !strings.Contains(Render("api/state/2"), `"world":2`) {
		t.Fatalf("api/state/2 should describe world 2")
	}
	if !strings.Contains(Render("api/player/"+alice.String()), `"seat":2,"home":2`) {
		t.Fatalf("player JSON should give alice's world")
	}
}

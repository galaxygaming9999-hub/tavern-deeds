package tavern

import (
	"chain/runtime"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/p/nt/ufmt/v0"
)

// The other tests play an open village. TestMigration closes it again.
func init() {
	sealed = true
}

func lotLine(x, y int, owner address, price, deposit int64, tends int, emoji, label string) string {
	e := 99
	for i, p := range Palette {
		if p == emoji {
			e = i
		}
	}
	return ufmt.Sprintf("%d,%d,%s,%d,%d,1000000,5000,100,2,%d,90,%d,%s", x, y, owner.String(), price, deposit, tends, e, label)
}

func TestMigration(cur realm, t *testing.T) {
	resetState()
	sealed = false
	defer func() { sealed = true }()
	a := testutils.TestAddress("mig-alice")
	b := testutils.TestAddress("mig-bob")
	data := lotLine(2, 1, a, 5_000_000, 300_000, 4, "🍺", "Alice's Inn") + ";" +
		lotLine(3, 1, a, 2_000_000, 100_000, 0, "🏠", "") + ";" +
		lotLine(9, 6, b, 7_000_000, 500_000, 1, "🐉", "bob")

	// Before Seal, players cannot act.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(2_000_000)
	uassert.AbortsWithMessage(t, cur, "the village is moving in from the old realm: back in a few minutes", func() {
		Buy(cross(cur), 1, 0, 0, 1_000_000, 1_000_000)
	})

	// Only the deployer may import.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(900_000)
	uassert.AbortsWithMessage(t, cur, "only the deployer can import lots", func() {
		Import(cross(cur), data)
	})

	// The coins sent must match the deposits exactly.
	testing.SetRealm(testing.NewUserRealm(Admin))
	withCoins(800_000)
	uassert.AbortsWithMessage(t, cur, "send exactly the deposits: 900000 ugnot, not 800000", func() {
		Import(cross(cur), data)
	})

	// withCoins issues coins even for calls that abort, so count from here.
	realmStart := ugnotOf(deedsAddr)
	testing.SetRealm(testing.NewUserRealm(Admin))
	withCoins(900_000)
	Import(cross(cur), data)
	h := runtime.ChainHeight()
	uassert.Equal(t, 3, wd.owned)
	uassert.Equal(t, 2, wd.holders)
	uassert.Equal(t, int64(900_000), ugnotOf(deedsAddr)-realmStart)
	p := wd.plots[1*Size+2]
	uassert.Equal(t, a, p.Owner)
	uassert.Equal(t, int64(5_000_000), p.Price)
	uassert.Equal(t, int64(300_000), p.Deposit)
	uassert.Equal(t, h, p.LastHeight)
	uassert.Equal(t, 4, p.Tends)
	uassert.Equal(t, int64(90), p.LastTend)
	uassert.Equal(t, "🍺", p.Emoji)
	uassert.Equal(t, "Alice's Inn", p.Label)
	uassert.Equal(t, 2, p.Sales)
	uassert.Equal(t, 0, seatOf(b))
	uassert.Equal(t, 5, countOf(tendsBy, a)+countOf(tendsBy, b))

	// The same lot cannot be imported twice.
	testing.SetRealm(testing.NewUserRealm(Admin))
	withCoins(100_000)
	uassert.AbortsWithMessage(t, cur, "(3,1) already has an owner", func() {
		Import(cross(cur), lotLine(3, 1, b, 2_000_000, 100_000, 0, "🏠", ""))
	})

	// Seal is deployer-only and opens play.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(0)
	uassert.AbortsWithMessage(t, cur, "only the deployer can seal the migration", func() {
		Seal(cross(cur))
	})
	testing.SetRealm(testing.NewUserRealm(Admin))
	withCoins(0)
	Seal(cross(cur))
	uassert.True(t, Open())

	testing.SetRealm(testing.NewUserRealm(Admin))
	withCoins(100_000)
	uassert.AbortsWithMessage(t, cur, "the migration is sealed: no more imports", func() {
		Import(cross(cur), lotLine(5, 5, b, 2_000_000, 100_000, 0, "🏠", ""))
	})

	// Imported deposits are real: tax runs from the import, and the owner can
	// take back what is left.
	testing.SkipHeights(PeriodBlocks)
	testing.SetRealm(testing.NewUserRealm(b))
	withCoins(0)
	Withdraw(cross(cur), 1, 9, 6, 500_000-PeriodTax(7_000_000)-1)
	uassert.Equal(t, int64(1), wd.plots[6*Size+9].Deposit)
	uassert.Equal(t, PeriodTax(5_000_000)+PeriodTax(2_000_000)+PeriodTax(7_000_000), wd.totalTax)

	// A newcomer can buy an imported lot at its price.
	c := testutils.TestAddress("mig-carol")
	testing.SetRealm(testing.NewUserRealm(c))
	withCoins(5_000_000 + 200_000)
	Buy(cross(cur), 1, 2, 1, 5_000_000, 5_000_000)
	uassert.Equal(t, c, wd.plots[1*Size+2].Owner)
}

func TestParseLots(t *testing.T) {
	a := testutils.TestAddress("parse")
	good := lotLine(0, 0, a, 1_000_000, 1, 0, "🏠", "")
	cases := []struct{ data, err string }{
		{"", "no lots to import"},
		{"1,2,3", "lot 1: want 13 or 16 fields, got 3"},
		{good + ";" + good, "lot 2: (0,0) appears twice"},
		{lotLine(12, 0, a, 1_000_000, 1, 0, "🏠", ""), "lot 1: "},
		{lotLine(0, 0, a, 10, 1, 0, "🏠", ""), "lot 1: "},
		{lotLine(0, 0, a, 1_000_000, 0, 0, "🏠", ""), "lot 1: deposit must be above zero"},
		{lotLine(0, 0, a, 1_000_000, 1, 0, "💩", ""), "lot 1: emoji is not in the palette"},
		{"0,0,nope,1000000,1,0,0,0,0,0,0,0,", "lot 1: \"nope\" is not an address"},
		{"0,0," + a.String() + ",1000000,-1,0,0,0,0,0,0,0,", "lot 1: field 5 is not a whole number"},
	}
	for _, c := range cases {
		_, err := parseLots(c.data)
		if err == nil {
			t.Errorf("%q: want error %q, got none", c.data, c.err)
			continue
		}
		if len(err.Error()) < len(c.err) || err.Error()[:len(c.err)] != c.err {
			t.Errorf("%q: want error starting %q, got %q", c.data, c.err, err.Error())
		}
	}
	lots, err := parseLots(good + ";" + lotLine(1, 0, a, 2_000_000, 5, 3, "🐉", "Hi there"))
	uassert.NoError(t, err)
	uassert.Equal(t, 2, len(lots))
}

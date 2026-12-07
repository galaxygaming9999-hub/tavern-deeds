package signboard

import (
	"chain"
	"chain/banker"
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

var boardAddr = chain.PackageAddress("gno.land/r/g19hrk47hvfctv67ra7k0sruaxgdv3qyk0zlze0h/village/signboard")

func withCoins(amount int64) {
	if amount > 0 {
		testing.IssueCoins(boardAddr, chain.Coins{{Denom: "ugnot", Amount: amount}})
		testing.SetOriginSend(chain.Coins{{Denom: "ugnot", Amount: amount}})
	} else {
		testing.SetOriginSend(chain.Coins{})
	}
}

func ugnotOf(addr address) int64 {
	return banker.NewReadonlyBanker().GetCoins(addr).AmountOf("ugnot")
}

func TestSignboardFlow(cur realm, t *testing.T) {
	a := testutils.TestAddress("sign-alice")
	b := testutils.TestAddress("sign-bob")
	start := ugnotOf(boardAddr)

	// Alice takes sign 1 for the 0.1 GNOT fee, priced at 1 GNOT with a 0.05 deposit.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(150_000)
	Buy(cross(cur), 1, 1_000_000, 100_000, "Ale on tap <script>!")
	holder, price, msg := Sign(1)
	uassert.Equal(t, a, holder)
	uassert.Equal(t, int64(1_000_000), price)
	uassert.Equal(t, "Ale on tap script!", msg) // unsafe characters dropped

	// She rewrites it.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(0)
	Write(cross(cur), 1, "Rooms free tonight")
	_, _, msg = Sign(1)
	uassert.Equal(t, "Rooms free tonight", msg)

	// Bob cannot write on her sign.
	testing.SetRealm(testing.NewUserRealm(b))
	withCoins(0)
	uassert.AbortsWithMessage(t, cur, "you do not hold sign 1", func() { Write(cross(cur), 1, "mine now") })

	// Bob buys it at her price; her line comes down and his goes up.
	testing.SetRealm(testing.NewUserRealm(b))
	withCoins(1_100_000)
	Buy(cross(cur), 1, 2_000_000, 1_000_000, "Bob was here")
	holder, _, msg = Sign(1)
	uassert.Equal(t, b, holder)
	uassert.Equal(t, "Bob was here", msg)
	uassert.Equal(t, int64(1_050_000), ugnotOf(a)) // her price and her deposit back

	// A buy above the max cost fails.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(2_200_000)
	uassert.AbortsWithMessage(t, cur, "the price is now 2 GNOT, above your limit of 1 GNOT", func() { Buy(cross(cur), 1, 3_000_000, 1_000_000, "back") })

	// Her claim fee share is hers to claim, and the realm stays solvent throughout.
	testing.SetRealm(testing.NewUserRealm(a))
	withCoins(0)
	Claim(cross(cur))
	uassert.True(t, ugnotOf(boardAddr)-start >= Owes())

	page := Render("")
	uassert.True(t, strings.Contains(page, "Bob was here"))
	uassert.True(t, strings.Contains(page, "Solvent"))
	uassert.True(t, strings.Contains(page, "Bob%20was%20here")) // painted on the sign picture
}

func TestCleanMessage(t *testing.T) {
	uassert.Equal(t, "Hi there!", cleanMessage("  Hi there! <>  "))
	uassert.Equal(t, MaxMessage, len(cleanMessage(strings.Repeat("a", 100))))
	uassert.Equal(t, "", cleanMessage("()[]{}<>"))
}

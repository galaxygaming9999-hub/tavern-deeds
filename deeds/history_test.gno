package tavern

import (
	"strings"
	"testing"

	"gno.land/p/nt/testutils/v0"
)

func TestImportHistory(t *testing.T) {
	resetState()
	sealed = false
	defer func() { sealed = true }()
	a, b := testutils.TestAddress("hist-a"), testutils.TestAddress("hist-b")
	data := "716,4264434,43000000,101000000,11,638;" + a.String() + ",12500000,244;" + b.String() + ",300000,0"

	if _, err := importHistory(a, data); err == nil || !strings.Contains(err.Error(), "only the deployer") {
		t.Fatalf("a player must not import history")
	}
	if _, err := importHistory(Admin, "1,2,3;"); err == nil {
		t.Fatalf("a short header must be refused")
	}
	if _, err := importHistory(Admin, "1,2,3,4,5,6;nope,1,2"); err == nil {
		t.Fatalf("a bad address must be refused")
	}
	n, err := importHistory(Admin, data)
	if err != nil {
		t.Fatal(err.Error())
	}
	if n != 2 || wd.txCount != 716 || wd.totalTax != 4264434 || wd.totalFees != 43000000 ||
		wd.totalVolume != 101000000 || wd.totalSales != 11 || wd.totalTends != 638 {
		t.Fatalf("counters not carried: %d players, tx %d, tax %d, fees %d, volume %d, sales %d, tends %d",
			n, wd.txCount, wd.totalTax, wd.totalFees, wd.totalVolume, wd.totalSales, wd.totalTends)
	}
	if getFrom(wd.earned, a) != 12500000 || countOf(tendsBy, a) != 244 || getFrom(wd.earned, b) != 300000 {
		t.Fatalf("player history not carried")
	}
	// It shows in the API and the page, and moves no coins.
	if !strings.Contains(renderPlayer(a), `"earned":12500000,"tends":244`) {
		t.Fatalf("player API: %s", renderPlayer(a))
	}
	if !strings.Contains(renderState(1), `"txCount":716`) {
		t.Fatalf("state API missing the carried tx count")
	}
	if owes() != 0 {
		t.Fatalf("history must not create a liability, owes %d", owes())
	}
	if _, err := importHistory(Admin, data); err == nil || !strings.Contains(err.Error(), "already imported") {
		t.Fatalf("history must import only once")
	}
	sealed = true
	historyImported = false
	if _, err := importHistory(Admin, data); err == nil || !strings.Contains(err.Error(), "sealed") {
		t.Fatalf("history must not import after Seal")
	}
}

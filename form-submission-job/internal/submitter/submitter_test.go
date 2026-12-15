package submitter

import (
	"strings"
	"testing"
	"time"
)

func TestExtractSearchTerm(t *testing.T) {
	tests := []struct {
		input string
		want  string
	}{
		{"Schwimm' in Bilk Düsseldorf", "Schwimm in"},
		{"Münster Therme Düsseldorf", "Münster Therme"},
		{"ABC Nesselwang", "ABC Nesselwang"},
	}

	for _, tt := range tests {
		got := extractSearchTerm(tt.input)
		if got != tt.want {
			t.Errorf("extractSearchTerm(%q) = %q, want %q", tt.input, got, tt.want)
		}
	}
}

func TestPollSubmitConfirmation_SucceedsImmediately(t *testing.T) {
	probes := 0
	err := pollSubmitConfirmation(50*time.Millisecond, time.Millisecond, func() (bool, string) {
		probes++
		return true, ""
	})
	if err != nil {
		t.Fatalf("expected confirmation, got %v", err)
	}
	if probes != 1 {
		t.Errorf("expected a single probe, got %d", probes)
	}
}

func TestPollSubmitConfirmation_SucceedsAfterRetries(t *testing.T) {
	probes := 0
	err := pollSubmitConfirmation(500*time.Millisecond, time.Millisecond, func() (bool, string) {
		probes++
		return probes >= 3, ""
	})
	if err != nil {
		t.Fatalf("expected confirmation, got %v", err)
	}
	if probes != 3 {
		t.Errorf("expected 3 probes, got %d", probes)
	}
}

func TestPollSubmitConfirmation_FailsOnRejectionWithoutRetrying(t *testing.T) {
	const banner = "Bitte triff eine Auswahl in Willst du noch einen weiteren Rechnungsbeleg hochladen?"
	probes := 0
	err := pollSubmitConfirmation(time.Second, time.Millisecond, func() (bool, string) {
		probes++
		return false, banner
	})
	if err == nil {
		t.Fatal("expected the rejected submit to fail")
	}
	if !strings.Contains(err.Error(), banner) {
		t.Errorf("expected the validation banner in the error, got %q", err)
	}
	if probes != 1 {
		t.Errorf("expected no retry after a rejection, got %d probes", probes)
	}
}

func TestPollSubmitConfirmation_TimesOut(t *testing.T) {
	probes := 0
	err := pollSubmitConfirmation(5*time.Millisecond, time.Millisecond, func() (bool, string) {
		probes++
		return false, ""
	})
	if err == nil {
		t.Fatal("expected a timeout error")
	}
	if !strings.Contains(err.Error(), "no confirmation screen appeared") {
		t.Errorf("unexpected error: %v", err)
	}
	if probes < 2 {
		t.Errorf("expected the probe to be retried, got %d probes", probes)
	}
}

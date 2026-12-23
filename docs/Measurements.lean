-- Lean 4.24 core. A summary and a proposed measurement are deterministic
-- functions of a trace. These claims assume exact readings. They say nothing
-- about noise, causality or the implementation of the search and instrument.
namespace Measurements

variable {Trace Summary Reading Output : Type}

-- Even a new feature computed from the summary and combined with that
-- summary in an arbitrary predictor cannot recover a discarded difference.
theorem collision_persists (summary : Trace → Summary) (target : Trace → Output)
    {x y : Trace} (same : summary x = summary y) (diff : target x ≠ target y)
    (derive : Summary → Reading) (predict : Summary → Reading → Output) :
    ¬ (predict (summary x) (derive (summary x)) = target x ∧
       predict (summary y) (derive (summary y)) = target y) := by
  rintro ⟨hx, hy⟩
  rw [same] at hx
  exact diff (hx.symm.trans hy)

-- This is relative to the summary. A retained raw trace might suffice.
theorem requires_more_information (summary : Trace → Summary) (measure : Trace → Reading)
    {x y : Trace} (same : summary x = summary y) (split : measure x ≠ measure y) :
    ¬ ∃ derive : Summary → Reading, ∀ t, derive (summary t) = measure t := by
  rintro ⟨derive, h⟩
  exact split ((h x).symm.trans ((congrArg derive same).trans (h y)))

-- A disagreement guarantees that at least one rival fails on any accepted
-- reading. Both could fail. With agreement, both pass or both fail together.
theorem probe_splits (f g : Trace → Output) (x : Trace) :
    f x ≠ g x ↔ ∀ obs, ¬ (f x = obs ∧ g x = obs) := by
  constructor
  · rintro h _ ⟨hf, hg⟩
    exact h (hf.trans hg.symm)
  · exact fun h eq => h _ ⟨eq, rfl⟩

theorem probe_ties (f g : Trace → Output) (x : Trace) (same : f x = g x)
    (obs : Output) : f x = obs ↔ g x = obs := by
  rw [same]

-- Count line breaks, not lines. The parser consumes CR LF as one break,
-- lone CR and lone LF as one each, and ignores all other events. In contrast,
-- the adjacency counter looks at every neighboring pair, advancing by one.
inductive Event where
  | cr | lf | text

open Event

def breaks : List Event → Nat
  | [] => 0
  | cr :: lf :: xs => (breaks xs).succ
  | cr :: xs => (breaks xs).succ
  | lf :: xs => (breaks xs).succ
  | text :: xs => breaks xs

def adjacent : List Event → Nat
  | [] => 0
  | e :: xs => match e, xs with
    | cr, lf :: _ => (adjacent xs).succ
    | _, _ => adjacent xs

def countCR : List Event → Nat
  | [] => 0
  | cr :: xs => (countCR xs).succ
  | _ :: xs => countCR xs

def countLF : List Event → Nat
  | [] => 0
  | lf :: xs => (countLF xs).succ
  | _ :: xs => countLF xs

-- The additive form witnesses that natural subtraction never truncates.
theorem balance (xs : List Event) :
    countCR xs + countLF xs = breaks xs + adjacent xs := by
  induction xs using breaks.induct with
  | case1 => rfl
  | case2 xs ih =>
    change (countCR xs).succ + (countLF xs).succ = (breaks xs).succ + (adjacent xs).succ
    rw [Nat.succ_add, Nat.succ_add]
    exact congrArg Nat.succ (congrArg Nat.succ ih)
  | case3 xs noLF ih =>
    have one : (countCR xs).succ + countLF xs = (breaks xs).succ + adjacent xs := by
      rw [Nat.succ_add, Nat.succ_add, ih]
    cases xs with
    | nil => exact one
    | cons e xs =>
      cases e with
      | cr | text => exact one
      | lf => exact False.elim (noLF _ rfl)
  | case4 xs ih =>
    change countCR xs + (countLF xs).succ = (breaks xs).succ + adjacent xs
    rw [Nat.succ_add]
    exact congrArg Nat.succ ih
  | case5 xs ih => exact ih

private theorem cancel (n k : Nat) : n + k - k = n := by
  induction k with
  | zero => rfl
  | succ k ih => exact (Nat.succ_sub_succ_eq_sub (n + k) k).trans ih

theorem line_breaks (xs : List Event) :
    breaks xs = countCR xs + countLF xs - adjacent xs := by
  rw [balance, cancel]

-- The histogram loses order. One more count, adjacent, recovers enough
-- information for this target on all finite traces by line_breaks above.
def histogram (xs : List Event) := (xs.length, countCR xs, countLF xs)

example : histogram [cr, lf] = histogram [lf, cr] ∧
    breaks [cr, lf] ≠ breaks [lf, cr] ∧ adjacent [cr, lf] ≠ adjacent [lf, cr] := by
  decide

#print axioms collision_persists
#print axioms requires_more_information
#print axioms probe_splits
#print axioms probe_ties
#print axioms line_breaks

end Measurements

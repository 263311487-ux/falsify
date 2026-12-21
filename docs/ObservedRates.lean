import Init

-- Counts are bounded by their positive totals. Compare exact products.
theorem sameObservedRate :
    0 < 800 ∧ 8 ≤ 800 ∧ 0 < 1000 ∧ 10 ≤ 1000 ∧
    8 * 1000 = 10 * 800 ∧ ¬ (8 * 1000 < 10 * 800) := by
  decide

-- A strict reversal. One event out of one versus two out of three.
theorem fewerDoesNotImplyLower :
    ¬ (∀ a b c d : Nat, 0 < b → 0 < d → a ≤ b → c ≤ d → a < c → a * d < c * b) := by
  intro rule
  have claimed := rule 1 1 2 3 (by decide) (by decide) (by decide) (by decide) (by decide)
  have opposite : 1 * 3 > 2 * 1 := by decide
  exact Nat.lt_asymm claimed opposite

#print axioms sameObservedRate
#print axioms fewerDoesNotImplyLower

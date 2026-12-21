import Init

-- Search, Feed, Ads have rates (2,4,6)/10 before and (6,5,5)/10 after.
-- At common weights x,y,z both weighted rates have denominator 10*W.
-- A floor of p/q guarantees strict improvement exactly when p/q > 1/7.
theorem falsify_checked (p q : Nat) (hq : 0 < q) (feasible : 3 * p ≤ q) :
    (∀ x y z : Nat, let W := x + y + z
      0 < W → p * W ≤ q * x → p * W ≤ q * y → p * W ≤ q * z →
      2 * x + 4 * y + 6 * z < 6 * x + 5 * y + 5 * z) ↔ 7 * p > q := by
  -- Subtracting the same baseline x + 3*y + 5*z leaves W and 5*x + 2*y.
  have compare (x y z : Nat) :
      2 * x + 4 * y + 6 * z < 6 * x + 5 * y + 5 * z ↔
      x + y + z < 5 * x + 2 * y := by
    have pair (a b c d : Nat) : a + b + (c + d) = a + c + (b + d) := by
      rw [Nat.add_assoc, Nat.add_left_comm b c, ← Nat.add_assoc]
    have old : 2 * x + 4 * y + 6 * z = x + 3 * y + 5 * z + (x + y + z) := by
      rw [Nat.succ_mul 1 x, Nat.one_mul, Nat.succ_mul 3 y, Nat.succ_mul 5 z,
          pair x x, pair (x + 3 * y)]
    have new : 6 * x + 5 * y + 5 * z = x + 3 * y + 5 * z + (5 * x + 2 * y) := by
      rw [Nat.succ_mul 5 x, Nat.add_comm (5 * x), Nat.succ_mul 4 y, Nat.succ_mul 3 y,
          Nat.succ_mul 1 y, Nat.one_mul, Nat.add_assoc (3 * y), pair x, Nat.add_right_comm]
    rw [old, new]
    exact ⟨Nat.lt_of_add_lt_add_left, fun h => Nat.add_lt_add_left h _⟩
  have seven (k : Nat) : 7 * k = 5 * k + 2 * k := by
    rw [Nat.succ_mul 6 k, Nat.succ_mul 5 k, Nat.succ_mul 1 k, Nat.one_mul, Nat.add_assoc]
  constructor
  · -- Necessity. Put all weight above the floor on Ads.
    intro all
    obtain ⟨r, hr⟩ := Nat.le.dest feasible
    have sum : p + p + (p + r) = q := by
      rw [← hr, Nat.succ_mul 2 p, Nat.succ_mul 1 p, Nat.one_mul, Nat.add_assoc (p + p)]
    have atFloor : p * (p + p + (p + r)) ≤ q * p := by
      rw [sum, Nat.mul_comm]
      exact Nat.le_refl _
    have worst := all p p (p + r) (sum.symm ▸ hq) atFloor atFloor
      (Nat.le_trans atFloor (Nat.mul_le_mul_left q (Nat.le_add_right p r)))
    have h := (compare p p (p + r)).mp worst
    rw [sum, ← seven] at h
    exact h
  · -- Sufficiency. The first two shares alone give 5*x + 2*y > W.
    intro cut x y z W hw hx hy _
    have assoc (a b c : Nat) : a * b * c = a * (b * c) := by
      induction c with
      | zero => rfl
      | succ c ih => rw [Nat.mul_succ, Nat.mul_succ, Nat.mul_add, ih]
    have swap (a b c : Nat) : a * (b * c) = b * (a * c) := by
      rw [← assoc, Nat.mul_comm a b, assoc]
    have lower := Nat.add_le_add (Nat.mul_le_mul_left 5 hx) (Nat.mul_le_mul_left 2 hy)
    rw [← seven, ← assoc, swap 5 q, swap 2 q, ← Nat.mul_add] at lower
    have strict := Nat.lt_of_lt_of_le (Nat.mul_lt_mul_of_pos_right cut hw) lower
    apply (compare x y z).mpr
    exact Nat.lt_of_not_ge fun rev => Nat.not_le_of_gt strict (Nat.mul_le_mul_left q rev)

#print axioms falsify_checked

import Init

-- Old rates are a/b and e/f. New rates are c/d and g/h.
-- The channel weights agree precisely when b*h = d*f.
theorem falsify_checked :
    ∀ a b c d e f g h : Nat,
      0 < b → 0 < d → 0 < f → 0 < h →
      a * d < c * b → e * h < g * f → b * h = d * f →
      (a + e) * (d + h) < (c + g) * (b + f) := by
  intro a b c d e f g h hb _hd hf _hh first second mix
  -- Use elementary arithmetic throughout so the proof needs no axioms.
  have assoc (x y z : Nat) : x * y * z = x * (y * z) := by
    induction z with
    | zero => rfl
    | succ z ih => rw [Nat.mul_succ, Nat.mul_succ, Nat.mul_add, ih]
  have expand (x y z : Nat) : (x + y) * z = x * z + y * z := by
    rw [Nat.mul_comm, Nat.mul_add, Nat.mul_comm z x, Nat.mul_comm z y]
  -- Rescale each strict inequality to the other channel's denominators.
  have rescale (x y p q r s : Nat) (hr : 0 < r)
      (inc : x * q < y * p) (fixed : p * s = q * r) : x * s < y * r := by
    have scaled := Nat.mul_lt_mul_of_pos_right inc hr
    rw [assoc, ← fixed, Nat.mul_comm p s, ← assoc,
        assoc y, Nat.mul_comm p r, ← assoc y] at scaled
    exact Nat.lt_of_not_ge fun rev => Nat.not_le_of_gt scaled (Nat.mul_le_mul_right p rev)
  have first' := rescale a c b d f h hf first mix
  have second' := rescale e g f h b d hb second (by
    rw [Nat.mul_comm f d, Nat.mul_comm h b]
    exact mix.symm)
  rw [expand, expand, Nat.mul_add, Nat.mul_add, Nat.mul_add, Nat.mul_add]
  exact Nat.add_lt_add (Nat.add_lt_add first first') (Nat.add_lt_add second' second)

#print axioms falsify_checked

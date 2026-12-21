-- Rates change by +u and -v in the same units. The break-even share is p/q.
private theorem threshold (u v p q : Nat) (huv : 0 < u + v) (hq : 0 < q)
    (cut : (u + v) * p = v * q) :
    ∀ x y : Nat, (x * u < y * v ↔ x * q < (x + y) * p) ∧
      (x * u = y * v ↔ x * q = (x + y) * p) ∧
      (x * u > y * v ↔ x * q > (x + y) * p) := by
  intro x y
  have assoc (a b c : Nat) : a * b * c = a * (b * c) := by
    induction c with
    | zero => rfl
    | succ c ih => rw [Nat.mul_succ, Nat.mul_succ, Nat.mul_add, ih]
  -- Clearing both denominators leaves the same additive term on both sides.
  have left : x * q * (u + v) = (x * u + x * v) * q := by
    rw [assoc, Nat.mul_comm q, ← assoc, Nat.mul_add]
  have right : (x + y) * p * (u + v) = (y * v + x * v) * q := by
    rw [assoc, Nat.mul_comm p, cut, ← assoc, Nat.mul_comm (x + y) v,
        Nat.mul_add, Nat.mul_comm v x, Nat.mul_comm v y, Nat.add_comm (x * v)]
  have scale (a b k : Nat) (hk : 0 < k) : a < b ↔ a * k < b * k :=
    ⟨fun h => Nat.mul_lt_mul_of_pos_right h hk,
     fun h => Nat.lt_of_not_ge fun rev => Nat.not_le_of_gt h (Nat.mul_le_mul_right k rev)⟩
  have compare (a b c d : Nat)
      (ac : c * (u + v) = (a + x * v) * q)
      (bd : d * (u + v) = (b + x * v) * q) : a < b ↔ c < d := by
    apply Iff.trans _ (scale c d _ huv).symm
    rw [ac, bd]
    exact Iff.trans ⟨fun h => Nat.add_lt_add_right h _, Nat.lt_of_add_lt_add_right⟩
      (scale _ _ q hq)
  have lt := compare _ _ _ _ left right
  have gt := compare _ _ _ _ right left
  refine ⟨lt, ?_, gt⟩
  have eq (a b : Nat) (ab : Not (a < b)) (ba : Not (b < a)) : a = b :=
    Nat.le_antisymm (Nat.le_of_not_lt ba) (Nat.le_of_not_lt ab)
  constructor
  · intro h
    exact eq _ _ (fun l => Nat.ne_of_lt (lt.mpr l) h)
      (fun g => Nat.ne_of_lt (gt.mpr g) h.symm)
  · intro h
    exact eq _ _ (fun l => Nat.ne_of_lt (lt.mp l) h)
      (fun g => Nat.ne_of_lt (gt.mp g) h.symm)

-- Positive changes in both channels stay positive under any nonempty mix.
private theorem strictMix (u v : Nat) (hu : 0 < u) (hv : 0 < v) :
    ∀ x y : Nat, 0 < x + y → 0 < x * u + y * v := by
  intro x y h
  cases x with
  | zero =>
    rw [Nat.zero_add] at h
    exact Nat.add_pos_right _ (Nat.mul_pos h hv)
  | succ x => exact Nat.add_pos_left (Nat.mul_pos (Nat.succ_pos x) hu) _

-- With a common rate denominator, compare the weighted numerators directly.
private theorem mixBoundary (a b c d u v p q : Nat)
    (first : c = a + u) (second : b = d + v)
    (huv : 0 < u + v) (hq : 0 < q) (cut : (u + v) * p = v * q) :
    ∀ x y : Nat, (x * c + y * d < x * a + y * b ↔ x * q < (x + y) * p) ∧
      (x * c + y * d = x * a + y * b ↔ x * q = (x + y) * p) ∧
      (x * c + y * d > x * a + y * b ↔ x * q > (x + y) * p) := by
  intro x y
  obtain ⟨lt, eq, gt⟩ := threshold u v p q huv hq cut x y
  rw [first, second, Nat.mul_add, Nat.mul_add, Nat.add_right_comm,
      ← Nat.add_assoc (x * a) (y * d) (y * v)]
  have cancel (k m n : Nat) : k + m < k + n ↔ m < n :=
    ⟨Nat.lt_of_add_lt_add_left, fun h => Nat.add_lt_add_left h k⟩
  refine ⟨(cancel _ _ _).trans lt, Iff.trans ?_ eq, (cancel _ _ _).trans gt⟩
  constructor
  · intro h
    exact Nat.le_antisymm
      (Nat.le_of_not_lt fun l => Nat.ne_of_lt (Nat.add_lt_add_left l _) h.symm)
      (Nat.le_of_not_lt fun l => Nat.ne_of_lt (Nat.add_lt_add_left l _) h)
  · exact congrArg (fun n => x * a + y * d + n)

-- Both rates rise, so every nonempty mix gains a strictly positive amount.
private theorem mixRises (a b c d u v : Nat)
    (first : c = a + u) (second : d = b + v) (hu : 0 < u) (hv : 0 < v) :
    ∀ x y : Nat, 0 < x + y → x * c + y * d > x * a + y * b := by
  intro x y h
  rw [first, second, Nat.mul_add, Nat.mul_add, ← Nat.add_assoc,
      Nat.add_right_comm (x * a) (x * u), Nat.add_assoc (x * a + y * b)]
  exact Nat.lt_add_of_pos_right (strictMix u v hu hv x y h)

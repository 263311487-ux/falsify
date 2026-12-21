import Init

namespace RateDecomposition

-- Work with differences of naturals to keep all arithmetic axiom-free.
private abbrev diff := Int.subNatNat

private theorem step (a b : Nat) : diff (a+1) (b+1) = diff a b := by
  unfold diff Int.subNatNat
  rw [Nat.succ_sub_succ_eq_sub, Nat.succ_sub_succ_eq_sub]

private theorem pos (a : Nat) : diff a 0 = Int.ofNat a := by
  unfold diff Int.subNatNat
  rw [Nat.zero_sub]
  rfl

private theorem addDiff (a b c d : Nat) :
    diff a b + diff c d = diff (a+c) (b+d) := by
  induction a generalizing b with
  | succ a ih =>
    cases b with
    | succ b => rw [step, Nat.succ_add, Nat.succ_add, step, ih]
    | zero =>
      clear ih
      rw [pos, Nat.zero_add]
      induction c generalizing d with
      | zero =>
        cases d with
        | zero => rw [pos, pos]; rfl
        | succ d => rfl
      | succ c ih' =>
        cases d with
        | zero => rw [pos, pos]; rfl
        | succ d => rw [step, ih']
                      <;> exact (step _ _).symm
  | zero =>
    rw [Nat.zero_add]
    induction c generalizing d with
    | succ c ih =>
      cases d with
      | zero =>
        cases b with
        | zero => rw [pos, pos]; exact congrArg Int.ofNat (Nat.zero_add _)
        | succ b => rw [pos]; rfl
      | succ d => rw [step, ih]; exact (step _ _).symm
    | zero =>
      cases b with
      | zero => rw [pos, Nat.zero_add]; cases d <;> rfl
      | succ b =>
        cases d with
        | zero => rw [pos]; exact Int.add_zero _
        | succ d => rw [Nat.succ_add]; rfl

#print axioms step
#print axioms pos
#print axioms addDiff

private theorem negDiff (a b : Nat) : -diff a b = diff b a := by
  induction a generalizing b with
  | zero => rw [pos]; cases b <;> rfl
  | succ a ih =>
    cases b with
    | zero => rw [pos]; rfl
    | succ b => rw [step, step, ih]

private theorem twice (a b : Nat) : 2 * diff a b = diff (a+a) (b+b) := by
  induction a generalizing b with
  | zero =>
    cases b with
    | zero => rfl
    | succ b =>
      change Int.negOfNat (2 * (b+1)) = diff 0 ((b+1)+(b+1))
      rw [Nat.two_mul, ← negDiff, pos]
      rfl
  | succ a ih =>
    cases b with
    | zero =>
      rw [pos, pos]
      exact congrArg Int.ofNat (Nat.two_mul _)
    | succ b =>
      rw [step, Nat.succ_add a, Nat.succ_add b, step, ih]
      exact (step _ _).symm

private theorem reprDiff (x : Int) : ∃ a b, x = diff a b := by
  cases x with
  | ofNat a => exact ⟨a, 0, (pos a).symm⟩
  | negSucc b => exact ⟨0, b+1, rfl⟩

private theorem pad (a b c : Nat) : diff (a+c) (b+c) = diff a b := by
  induction c with
  | zero => rfl
  | succ c ih => exact (step _ _).trans ih

#print axioms negDiff
#print axioms twice
#print axioms reprDiff
#print axioms pad

private theorem mulDiff (a b c d : Nat) :
    diff a b * diff c d = diff (a*c+b*d) (a*d+b*c) := by
  have expand (x y z : Nat) : (x+y)*z = x*z+y*z := by
    rw [Nat.mul_comm, Nat.mul_add, Nat.mul_comm z x, Nat.mul_comm z y]
  induction a generalizing b with
  | succ a ih =>
    cases b with
    | succ b =>
      rw [step, ih, expand a, expand b, expand a, expand b, ← pad _ _ (1*c+1*d)]
      conv => lhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]
      conv => rhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]
    | zero =>
      clear ih
      rw [pos, Nat.zero_mul, Nat.zero_mul]
      change Int.ofNat (a+1) * diff c d = diff ((a+1)*c) ((a+1)*d)
      induction c generalizing d with
      | zero =>
        cases d with
        | zero => rfl
        | succ d => rw [← negDiff, pos]; rfl
      | succ c ih =>
        cases d with
        | zero => rw [pos, Nat.mul_zero, pos]; rfl
        | succ d => rw [step, ih, Nat.mul_succ _ c, Nat.mul_succ _ d, pad]
  | zero =>
    rw [Nat.zero_mul, Nat.zero_mul, Nat.zero_add, Nat.zero_add]
    induction c generalizing d with
    | zero =>
      cases d with
      | zero => cases b <;> rfl
      | succ d =>
        cases b with
        | zero => change Int.negOfNat (0 * (d+1)) = diff (0 * (d+1)) 0; rw [Nat.zero_mul]; rfl
        | succ b => rw [Nat.mul_zero, pos]; rfl
    | succ c ih =>
      cases d with
      | zero =>
        rw [pos, ← negDiff, pos]
        cases b with
        | zero => change Int.ofNat (0 * (c+1)) = diff 0 (0 * (c+1)); rw [Nat.zero_mul]; rfl
        | succ b => rfl
      | succ d => rw [step, ih, Nat.mul_succ _ c, Nat.mul_succ _ d, pad]

#print axioms mulDiff

-- A and D are the old and new totals on a common denominator.
-- B uses new rates with old shares, C uses old rates with new shares.
def withinTwice (A B C D : Int) := (B - A) + (D - C)
def mixTwice (A B C D : Int) := (C - A) + (D - B)

theorem decomposition (A B C D : Int) :
    withinTwice A B C D + mixTwice A B C D = 2 * (D - A) := by
  obtain ⟨a, a', rfl⟩ := reprDiff A
  obtain ⟨b, b', rfl⟩ := reprDiff B
  obtain ⟨c, c', rfl⟩ := reprDiff C
  obtain ⟨d, d', rfl⟩ := reprDiff D
  simp only [withinTwice, mixTwice, Int.sub_eq_add_neg, negDiff, addDiff, twice]
  rw [← pad ((d + a') + (d + a')) ((d' + a) + (d' + a)) (b+b'+c+c')]
  (conv => lhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]) <;>
    (conv => rhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm])

theorem reversal (A B C D : Int) :
    withinTwice D C B A = -withinTwice A B C D ∧
    mixTwice D C B A = -mixTwice A B C D := by
  obtain ⟨a, a', rfl⟩ := reprDiff A
  obtain ⟨b, b', rfl⟩ := reprDiff B
  obtain ⟨c, c', rfl⟩ := reprDiff C
  obtain ⟨d, d', rfl⟩ := reprDiff D
  constructor <;>
    simp only [withinTwice, mixTwice, Int.sub_eq_add_neg, negDiff, addDiff] <;>
    (conv => lhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]) <;>
    (conv => rhs; simp only [Nat.add_assoc, Nat.add_left_comm, Nat.add_comm])

#print axioms decomposition
#print axioms reversal

-- For one channel, shares s,t share a denominator, as do rates p,q.
-- Each term uses the sum of the two endpoints, avoiding division by two.
theorem channel (s t p q : Int) :
    (s+t)*(q-p) + (p+q)*(t-s) = 2*(t*q-s*p) := by
  have expand (x y z : Nat) : (x+y)*z = x*z+y*z := by
    rw [Nat.mul_comm, Nat.mul_add, Nat.mul_comm z x, Nat.mul_comm z y]
  obtain ⟨a, b, rfl⟩ := reprDiff s
  obtain ⟨c, d, rfl⟩ := reprDiff t
  obtain ⟨e, f, rfl⟩ := reprDiff p
  obtain ⟨g, h, rfl⟩ := reprDiff q
  simp only [Int.sub_eq_add_neg, negDiff, addDiff, mulDiff, twice, Nat.mul_add, expand]
  conv =>
    rhs
    rw [← pad _ _ (a*g+b*h+a*h+b*g+c*e+d*f+c*f+d*e)]
  conv => lhs; simp only [Nat.mul_comm, Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]
  conv => rhs; simp only [Nat.mul_comm, Nat.add_assoc, Nat.add_left_comm, Nat.add_comm]

#print axioms channel

end RateDecomposition

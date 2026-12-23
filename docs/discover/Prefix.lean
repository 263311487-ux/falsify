-- Lean 4.24 core. Indices start at 1.
namespace Discovery

-- Pascal's recurrence, including zero above the diagonal.
def choose : Nat → Nat → Nat
  | _, 0 => 1
  | 0, _ + 1 => 0
  | m + 1, k + 1 => choose m k + choose m (k + 1)

private theorem above {m n : Nat} (lt : m < n) : choose m n = 0 := by
  induction m generalizing n with
  | zero =>
    cases n with
    | zero => exact False.elim (Nat.not_lt_zero _ lt)
    | succ n => rfl
  | succ m ih =>
    cases n with
    | zero => exact False.elim (Nat.not_lt_zero _ lt)
    | succ n =>
      have h := Nat.lt_of_succ_lt_succ lt
      change choose m n + choose m (n + 1) = 0
      rw [ih h, ih (Nat.lt_succ_of_lt h)]

private theorem diagonal (n : Nat) : choose n n = 1 := by
  induction n with
  | zero => rfl
  | succ n ih =>
    change choose n n + choose n (n + 1) = 1
    rw [ih, above (Nat.lt_succ_self n)]

-- Keep the proof independent of propositional extensionality.
private theorem zeroTimes (z : Int) : 0 * z = 0 := by
  cases z with
  | ofNat k => exact congrArg Int.ofNat (Nat.zero_mul k)
  | negSucc k => exact congrArg Int.negOfNat (Nat.zero_mul (k + 1))

private theorem zeroPlus (z : Int) : 0 + z = z := by
  cases z with
  | ofNat k => exact congrArg Int.ofNat (Nat.zero_add k)
  | negSucc k => rfl

private theorem cancel (z : Int) : z - z = 0 := by
  have h (m : Nat) : Int.subNatNat m m = 0 := by
    unfold Int.subNatNat
    rw [Nat.sub_self]
    rfl
  cases z with
  | ofNat n =>
    cases n with
    | zero => rfl
    | succ n => exact h (n + 1)
  | negSucc n => exact h (n + 1)

-- C(i-1,n) vanishes on 1..n and equals 1 at n+1.
def extend (f : Nat → Int) (n : Nat) (y : Int) (i : Nat) : Int :=
  let w := Int.ofNat (choose (i - 1) n)
  f i - w * f (n + 1) + w * y

theorem preserves (f : Nat → Int) (n : Nat) (y : Int) (i : Nat)
    (pos : 1 ≤ i) (le : i ≤ n) : extend f n y i = f i := by
  have lt := Nat.lt_of_lt_of_le (Nat.sub_lt pos (Nat.succ_pos 0)) le
  unfold extend
  rw [above lt]
  change f i - 0 * f (n + 1) + 0 * y = f i
  rw [zeroTimes, zeroTimes, Int.add_zero]
  exact Int.add_zero _

theorem nextValue (f : Nat → Int) (n : Nat) (y : Int) :
    extend f n y (n + 1) = y := by
  unfold extend
  rw [Nat.succ_sub_one, diagonal]
  change f (n + 1) - 1 * f (n + 1) + 1 * y = y
  rw [Int.one_mul, Int.one_mul, cancel, zeroPlus]

def observations (f : Nat → Int) : Nat → List Int
  | 0 => []
  | n + 1 => observations f n ++ [f (n + 1)]

private theorem sameRecord (f : Nat → Int) (n : Nat) (y : Int)
    (m : Nat) (le : m ≤ n) : observations (extend f n y) m = observations f m := by
  induction m with
  | zero => rfl
  | succ m ih =>
    change observations (extend f n y) m ++ [extend f n y (m + 1)] =
        observations f m ++ [f (m + 1)]
    rw [ih (Nat.le_of_succ_le le), preserves f n y _ (Nat.succ_pos m) le]

theorem anyNext (f : Nat → Int) (n : Nat) (y : Int) :
    ∃ g : Nat → Int, observations g n = observations f n ∧ g (n + 1) = y :=
  ⟨extend f n y, sameRecord f n y n (Nat.le_refl n), nextValue f n y⟩

theorem rivals (f : Nat → Int) (n : Nat) :
    ∃ g h : Nat → Int, observations g n = observations f n ∧
      observations h n = observations f n ∧ g (n + 1) ≠ h (n + 1) := by
  obtain ⟨g, gAgree, gNext⟩ := anyNext f n 0
  obtain ⟨h, hAgree, hNext⟩ := anyNext f n 1
  refine ⟨g, h, gAgree, hAgree, ?_⟩
  rw [gNext, hNext]
  decide

theorem noUniversalGuess (f : Nat → Int) (n : Nat) (guess : List Int → Int) :
    ∃ g : Nat → Int, observations g n = observations f n ∧
      guess (observations g n) ≠ g (n + 1) := by
  obtain ⟨g, h, gAgree, hAgree, differ⟩ := rivals f n
  by_cases correct : guess (observations g n) = g (n + 1)
  · refine ⟨h, hAgree, fun both => differ ?_⟩
    exact correct.symm.trans ((congrArg guess (gAgree.trans hAgree.symm)).trans both)
  · exact ⟨g, gAgree, correct⟩

def doubling (i : Nat) : Int := 2 ^ (i - 1)
def regions (i : Nat) : Int := Int.ofNat (1 + choose i 2 + choose i 4)

theorem sixthTerm :
    observations doubling 5 = [1, 2, 4, 8, 16] ∧
    observations regions 5 = [1, 2, 4, 8, 16] ∧
    doubling 6 = 32 ∧ regions 6 = 31 := by decide

#print axioms preserves
#print axioms nextValue
#print axioms anyNext
#print axioms rivals
#print axioms noUniversalGuess
#print axioms sixthTerm

end Discovery

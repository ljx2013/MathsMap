---
id: "0002"
title: "斐波那契数列"
type: "single"
knowledge: ["斐波那契数列","递推"]
difficulty: 1
source: "个人题目"
year: 2026
tags: ["斐波那契数列","递推"]
---

## 题面

下列选项中，运用了递推思想正确的求斐波那契数列的第 $n$ 项的是（ ）

A. $F_n=F_{n-1}+F_{n-2}\quad(n\geq 3,n\in \mathbb{R})$  
B. $F_n=F_{n+1}+F_{n+2}\quad(n\geq 3,n\in \mathbb{R})$  
C. $F_n=F_{n-1}+F_{n+2}\quad(n\geq 3,n\in \mathbb{R})$  
D. $F_n=F_{n+1}+F_{n-2}\quad(n\geq 3,n\in \mathbb{R})$

## 答案

A

## 题解

斐波那契数列满足 $F_1=F_2=1$，且当 $n\geq 3$ 时 $F_n=F_{n-1}+F_{n-2}$，即每一项等于前两项之和，符合递推思想。B、C、D 的下标关系均不能由前两项推出第 $n$ 项，故选 A。

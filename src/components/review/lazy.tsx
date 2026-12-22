"use client"

import dynamic from "next/dynamic"

/*
 * The review page serves two different reviews: cards (everyone) and notes (the owner).
 * Split here, so each person only downloads their own.
 */
export const CardReview = dynamic(() => import("./card-review").then((m) => m.CardReview))
export const HomeReview = dynamic(() => import("./home-review").then((m) => m.HomeReview))
export const ReviewSession = dynamic(() => import("./review-session").then((m) => m.ReviewSession))

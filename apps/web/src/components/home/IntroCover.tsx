import type { RefObject } from "react";
import Image from "next/image";
import Link from "next/link";
import LegacyIcon from "@/components/ui/LegacyIcon";
import styles from "./IntroCover.module.css";

interface IntroCoverProps {
  triggerRef?: RefObject<HTMLButtonElement | null>;
  onDraw?: () => void;
  isNavigating?: boolean;
}

export default function IntroCover({ triggerRef, onDraw, isNavigating }: IntroCoverProps) {
  return (
    <section id="intro" className={styles.cover} aria-labelledby="intro-heading">
      <div className={styles.sheet}>
        <div className={styles.chapter}>
          <span>CHAPTER I</span>
          <span aria-hidden="true" />
          当下之镜
        </div>
        <h1 id="intro-heading" className={styles.heading}>
          借一张牌，<br />看见此刻的自己<span>。</span>
        </h1>
        <p className={styles.description}>
          跟着塔罗牌的提示，理一理心情，<br />想想今天能为自己做点什么。
        </p>
        <div className={styles.actions}>
          <button
            ref={triggerRef}
            type="button"
            aria-haspopup="dialog"
            disabled={!onDraw || isNavigating}
            onClick={(event) => {
              event.currentTarget.focus({ preventScroll: true });
              onDraw?.();
            }}
            className={styles.draw}
          >
            <span className={styles.art} aria-hidden="true">
              <svg className={styles.compass} viewBox="0 0 460 460" fill="none">
                <circle cx="230" cy="230" r="209" />
                <circle cx="230" cy="230" r="195" strokeDasharray="1 6" strokeLinecap="round" />
                {[0, 90, 180, 270].map((angle) => (
                  <path
                    key={angle}
                    transform={`rotate(${angle} 230 230)`}
                    d="M230 3Q232 20 241 21Q232 22 230 39Q228 22 219 21Q228 20 230 3Z"
                    fill="currentColor"
                  />
                ))}
              </svg>
              {["left", "right", "center"].map((side) => (
                <Image
                  key={side}
                  className={styles.card}
                  src="/cardsV2/back.png"
                  alt=""
                  width={300}
                  height={510}
                  sizes="(max-width: 767px) 155px, 250px"
                  quality={80}
                  loading="eager"
                  fetchPriority="high"
                  draggable={false}
                />
              ))}
            </span>
            <span className={styles.label}>
              抽一张当下之镜
              <LegacyIcon name="arrow_forward" className="text-xl" />
            </span>
          </button>
          <Link href="/new" className={styles.question}>我有一个具体的问题</Link>
        </div>
        <p className={styles.note} role="status">
          {!onDraw ? "正在准备牌组…" : "无需登录或填写问题 · 翻牌不占用 AI 解读额度"}
        </p>
      </div>
    </section>
  );
}

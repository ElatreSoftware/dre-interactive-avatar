import clsx from "clsx";
import { MessageSender, type AvatarMessage } from "@/avatar";
import { useLoungeCopy } from "./copy";
import styles from "./LoungeCall.module.css";

/**
 * One turn of the conversation. The web app's version turns "@patient" into a
 * chip; the lounge has no patients to mention, so it shows plain text.
 */
export function MessageBubble({ message, speakerName }: { message: AvatarMessage; speakerName: string }) {
  const copy = useLoungeCopy();
  const isUser = message.sender === MessageSender.USER;

  return (
    <li
      data-role={message.sender}
      data-partial={message.isPartial || undefined}
      className={clsx(styles.message, isUser && styles.messageUser)}
    >
      <div className={clsx(styles.bubble, isUser && styles.bubbleUser, message.isPartial && styles.bubblePartial)}>
        <span className={styles.srOnly}>{isUser ? copy.messages.youSaid : copy.messages.saidBy(speakerName)}</span>
        {message.message}
      </div>
      {message.wasInterrupted ? <span className={styles.interrupted}>{copy.messages.interrupted}</span> : null}
    </li>
  );
}

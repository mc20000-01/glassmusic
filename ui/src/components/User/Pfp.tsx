/** User avatar with a generated fallback.
 */
import { Container } from "flufi-ui/components";
import { addClass, addStyles } from "flufi-ui/common";
import type { User } from "../../common/net/types";

import "./style.css";

export type UserPfpProps = {
    size?: number,
    override?: string,
    class?: string
} & (
    { username: string } |
    { user: User }
);

export function UserPfp(props: UserPfpProps) {
    let username: string;
    if ("username" in props)
        username = props.username;
    else
        username = props.user.username;
    
    return (
        <Container
            class={addClass("pfp", props.class)}
            other={{
                style: addStyles(
                    props.size != null && {
                        "width": props.size,
                        "height": props.size
                    }
                ),
            }}
        >
            {/* flufi's Image drops `alt`; native images keep the avatar named
                and the decorative overlay out of the a11y tree. */}
            <img class="pfp" src={`https://avatars.rotur.dev/${username}`} alt={`${username} avatar`} />
            <img class="overlay" src={`https://avatars.rotur.dev/.overlay/${username}`} alt="" aria-hidden="true" />
        </Container>
    )
}
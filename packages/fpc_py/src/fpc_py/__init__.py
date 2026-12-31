import random
import time
from math import sqrt

import joblib
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey

from fpc_py.download import model_path
from fpc_py.utils import session_features, trajectory_features


def movement_matches_buttons(movements, positions, sizes):
    # accumulate movements
    accumulated_x = []
    accumulated_y = []
    for m in movements:
        accumulated_y.append(0)
        accumulated_x.append(0)
        for n in m:
            accumulated_x[-1] += n[1]
            accumulated_y[-1] += n[2]
        accumulated_y[-1] = accumulated_y[-1] / sizes[0] * 100
        accumulated_x[-1] = accumulated_x[-1] / sizes[0] * 100
    # print(accumulated_x, accumulated_y)

    for i in range(1, len(movements)):
        should_have_moved_x = positions[i][0] - positions[i - 1][0]
        should_have_moved_y = positions[i][1] - positions[i - 1][1]
        # print(i, accumulated_x[i], accumulated_y[i], should_have_moved_x, should_have_moved_y)
        if (
            accumulated_x[i] + sizes[1] > should_have_moved_x
            and accumulated_x[i] < should_have_moved_x + sizes[1]
        ) and (
            accumulated_y[i] + sizes[1] > should_have_moved_y
            and accumulated_y[i] < should_have_moved_y + sizes[1]
        ):
            continue
        else:
            return False

    return True


class FpcInstance:
    def __init__(
        self,
        model=None,
        min_separation: int = 20,
        movement_count: int = 5,
        expiration_time_min: float = 1.0,
        min_straighness: float = 0.5,
        private_key: Ed25519PrivateKey | None = None,
    ):
        self.MIN_SEPARATION = min_separation
        self.NUMBER_OF_MOVEMENTS = movement_count
        self.EXPIRATION_TIME_MIN = expiration_time_min
        self.MIN_MOVEMENT_STRAIGHNESS = min_straighness
        self.private_key = private_key if private_key else Ed25519PrivateKey.generate()
        self.public_key = self.private_key.public_key()
        if not model:
            self.model = joblib.load(model_path())
        else:
            self.model = model

    def detect(self, movement):
        features = session_features([movement]).reshape(1, -1)
        probabilities = self.model.predict_proba(features)[0]
        return probabilities

    def check_capcha_verified(self, remote_addr, recovered_sign, recovered_message):
        try:
            if (
                time.time() - float(recovered_message.decode("utf-8").split(",")[1])
                < 60 * self.EXPIRATION_TIME_MIN
            ):
                self.public_key.verify(recovered_sign, recovered_message)
                # print("correct")
                return True
            else:
                # print("expired")
                return False
        except:
            # print("incorrect")
            return False

    def prepare_widget(self, remote_addr):
        positions = []
        positions.append([random.random() * 100, random.random() * 100])
        while len(positions) < self.NUMBER_OF_MOVEMENTS:
            nx = random.random() * 100
            ny = random.random() * 100
            if (
                sqrt((positions[-1][0] - nx) ** 2 + (positions[-1][1] - ny) ** 2)
                >= self.MIN_SEPARATION
            ):
                positions.append([nx, ny])
        positions_message = (str(positions) + ";" + remote_addr).encode("utf-8")

        return {
            "positions": positions,
            "cookies": {
                "fpc_pos": positions_message,
                "fpc_pos_sign": self.private_key.sign(positions_message),
            },
        }

    def process_widget_callback(
        self, remote_addr, movements, size, recovered_sign, recovered_message
    ):
        # verify positions are the given ones
        try:
            if recovered_message.decode("utf-8").split(";")[1] != remote_addr:
                return {
                    "message": "The positions were signed with another ip attached to them",
                    "error": "no_ip_attached",
                }

            self.public_key.verify(recovered_sign, recovered_message)

        except:
            return {
                "message": "Error, the positions in the body are not signed by the server",
                "error": "invalid_signature",
            }

        # verify movements match positions
        pos = eval(recovered_message.decode("utf-8").split(";")[0])
        mov = movements
        if not movement_matches_buttons(mov, pos, size):
            return {
                "message": "These movements do not match the positions given by the server",
                "error": "movements_notmatch_positions",
            }

        # detect if movements are not straight enough
        for m in mov:
            features = trajectory_features(m)
            if features[4] < self.MIN_MOVEMENT_STRAIGHNESS:
                return {
                    "message": "Some movements were overcomplicated, please try to make straighter lines",
                    "error": "overcomplicated_movements",
                }

        # detect humanity in movements
        human_score = 0

        for m in mov:
            detection = self.detect(m)
            human_score += detection[0] - detection[1]

        if human_score > 0:
            message = (remote_addr + "," + str(time.time())).encode("utf-8")

            return {
                "message": str(human_score),
                "cookies": {
                    "fpc_sign": self.private_key.sign(message),
                    "fpc_message": message,
                },
            }
        else:
            return {"message": str(human_score)}

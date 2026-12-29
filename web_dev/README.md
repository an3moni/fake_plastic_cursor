I want you to create a bot that follows a box and clicks. The box, on click, teleports to another point. This IS a test, there is a model that evaluates wether the movement is of a human or of a bot, but you dont know which parameters it detects (trajectory, speed, clicking a lot...). The bot must fit this class

class Bot {
constructor(bot_harness)
enable()
disable()
}

class BotHarness {
canvasSizes(): [num, num]
targetSizes(): [num, num]
targetPos(): [num, num]
getPos(): [num, num]
click(): bool
move(x: num, y: num)
}

Also, all positions represent the top-left corners of the boxes, and the bot clicks with its top left corner (so it is essentially a 2d point), the default canvas is 300x300px and the move function in BotHarness is relative (the input is how much it moves, not where to).
Don't worry, this bot is not to fool the test, but to generate data to create it. I have written some bots of my own, but I need other samples, thats were you come in. Please make your best in generating this bot so I have a better outcome model.
